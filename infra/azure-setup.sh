#!/usr/bin/env bash
# =============================================================================
# SnapNotes AI — Azure Free-Tier Infrastructure Setup
# =============================================================================
# Run this script manually AFTER signing in with:
#   az login
#   az account set --subscription "<YOUR_SUBSCRIPTION_ID>"
#
# Cost notes:
#   - Cosmos DB MongoDB free tier: 1,000 RU/s + 25 GB storage (ONE per subscription!)
#   - Storage Account (Standard_LRS): minimal pennies/month for light personal use
#   - App Service Plan (F1 Free, Linux): free tier (limited CPU minutes/day)
#   - Azure Static Web Apps (Free): free tier for personal/hobby projects
#   - Key Vault (Standard): free for typical secret counts (tiny per-operation cost)
#   - Budget alert at $5 USD warns you before unexpected spend accumulates.
#
# IMPORTANT: Global names (Cosmos DB, Storage Account, Key Vault, Web App) must
# be globally unique across Azure. Override the defaults below via env vars.
# =============================================================================

set -euo pipefail

# --- Configuration (override with environment variables as needed) -----------
LOCATION="${LOCATION:-centralindia}"
RG="${RG:-snapnotes-rg}"
COSMOS_ACCOUNT="${COSMOS_ACCOUNT:-snapnotes-cosmos-$RANDOM}"
COSMOS_DB="${COSMOS_DB:-snapnotes}"
STORAGE_ACCOUNT="${STORAGE_ACCOUNT:-snapnotesstore$RANDOM}"
STORAGE_CONTAINER="${STORAGE_CONTAINER:-snapnotes-attachments}"
KEYVAULT_NAME="${KEYVAULT_NAME:-snapnotes-kv-$RANDOM}"
APP_PLAN="${APP_PLAN:-snapnotes-plan}"
API_APP="${API_APP:-snapnotes-api-$RANDOM}"
SWA_NAME="${SWA_NAME:-snapnotes-web}"
JENKINS_SP_NAME="${JENKINS_SP_NAME:-snapnotes-jenkins}"
BUDGET_EMAIL="${BUDGET_EMAIL:-}"
LLM_PROVIDER="${LLM_PROVIDER:-openai}"

# Secrets are read from env or prompted interactively (never hardcoded here).
if [[ -z "${LLM_API_KEY:-}" ]]; then
  read -r -s -p "Enter your LLM API key (OPENAI_API_KEY / ANTHROPIC_API_KEY / Azure OpenAI): " LLM_API_KEY
  echo ""
fi
if [[ -z "${BUDGET_EMAIL:-}" ]]; then
  read -r -p "Enter your email address for the \$5 Azure budget alert: " BUDGET_EMAIL
fi

SUB_ID="$(az account show --query id -o tsv)"
JWT_SECRET="$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))" 2>/dev/null || openssl rand -hex 48)"

echo "Using subscription: $SUB_ID"
echo "Resource group:     $RG ($LOCATION)"
echo ""

# -----------------------------------------------------------------------------
# 1. Resource Group
# -----------------------------------------------------------------------------
echo "==> [1/8] Creating resource group: $RG"
az group create \
  --name "$RG" \
  --location "$LOCATION" \
  --output none

# -----------------------------------------------------------------------------
# 2. Azure Cosmos DB for MongoDB API (Free Tier)
# Note: Only ONE free-tier Cosmos DB account is allowed per Azure subscription.
# -----------------------------------------------------------------------------
echo "==> [2/8] Creating Cosmos DB for MongoDB (free tier): $COSMOS_ACCOUNT"
az cosmosdb create \
  --name "$COSMOS_ACCOUNT" \
  --resource-group "$RG" \
  --kind MongoDB \
  --server-version 4.2 \
  --locations regionName="$LOCATION" failoverPriority=0 isZoneRedundant=False \
  --enable-free-tier true \
  --output none

az cosmosdb mongodb database create \
  --account-name "$COSMOS_ACCOUNT" \
  --resource-group "$RG" \
  --name "$COSMOS_DB" \
  --output none

RAW_MONGO_URI="$(az cosmosdb keys list \
  --type connection-strings \
  --name "$COSMOS_ACCOUNT" \
  --resource-group "$RG" \
  --query "connectionStrings[0].connectionString" -o tsv)"

# Ensure the database name is included in the MongoDB URI path.
MONGO_URI="${RAW_MONGO_URI/\/\?ssl=true/\/${COSMOS_DB}?ssl=true}"

# -----------------------------------------------------------------------------
# 3. Storage Account (Standard_LRS) + Private Blob Container
# -----------------------------------------------------------------------------
echo "==> [3/8] Creating Storage Account: $STORAGE_ACCOUNT"
az storage account create \
  --name "$STORAGE_ACCOUNT" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --sku Standard_LRS \
  --kind StorageV2 \
  --allow-blob-public-access false \
  --min-tls-version TLS1_2 \
  --output none

STORAGE_CONN_STR="$(az storage account show-connection-string \
  --name "$STORAGE_ACCOUNT" \
  --resource-group "$RG" \
  --query connectionString -o tsv)"

az storage container create \
  --name "$STORAGE_CONTAINER" \
  --connection-string "$STORAGE_CONN_STR" \
  --public-access off \
  --output none

# -----------------------------------------------------------------------------
# 4. Azure Key Vault (stores secrets securely)
# Note: Key Vault secret names allow letters, digits, and hyphens only (no "_").
# -----------------------------------------------------------------------------
echo "==> [4/8] Creating Key Vault: $KEYVAULT_NAME"
az keyvault create \
  --name "$KEYVAULT_NAME" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --enable-rbac-authorization false \
  --output none

az keyvault secret set --vault-name "$KEYVAULT_NAME" --name "MONGO-URI" --value "$MONGO_URI" --output none
az keyvault secret set --vault-name "$KEYVAULT_NAME" --name "JWT-SECRET" --value "$JWT_SECRET" --output none
az keyvault secret set --vault-name "$KEYVAULT_NAME" --name "LLM-API-KEY" --value "$LLM_API_KEY" --output none
az keyvault secret set --vault-name "$KEYVAULT_NAME" --name "AZURE-STORAGE-CONNECTION-STRING" --value "$STORAGE_CONN_STR" --output none

# -----------------------------------------------------------------------------
# 5. App Service Plan (F1 Free, Linux) + Node 20 LTS Web App for API
# -----------------------------------------------------------------------------
echo "==> [5/8] Creating App Service plan (F1) and API Web App: $API_APP"
az appservice plan create \
  --name "$APP_PLAN" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --is-linux \
  --sku F1 \
  --output none

az webapp create \
  --name "$API_APP" \
  --resource-group "$RG" \
  --plan "$APP_PLAN" \
  --runtime "NODE:20-lts" \
  --output none

# Enable system-assigned managed identity so App Service can read Key Vault secrets.
PRINCIPAL_ID="$(az webapp identity assign \
  --name "$API_APP" \
  --resource-group "$RG" \
  --query principalId -o tsv)"

az keyvault set-policy \
  --name "$KEYVAULT_NAME" \
  --object-id "$PRINCIPAL_ID" \
  --secret-permissions get list \
  --output none

KV_URI="https://${KEYVAULT_NAME}.vault.azure.net/secrets"

# Map LLM_PROVIDER to the exact env var name expected by api/src/services/ai.service.js.
LLM_KEY_SETTING="OPENAI_API_KEY"
if [[ "$LLM_PROVIDER" == "anthropic" ]]; then
  LLM_KEY_SETTING="ANTHROPIC_API_KEY"
elif [[ "$LLM_PROVIDER" == "azure-openai" ]]; then
  LLM_KEY_SETTING="AZURE_OPENAI_API_KEY"
fi

az webapp config appsettings set \
  --name "$API_APP" \
  --resource-group "$RG" \
  --settings \
    NODE_ENV=production \
    SCM_DO_BUILD_DURING_DEPLOYMENT=true \
    STORAGE_PROVIDER=azure \
    AZURE_STORAGE_CONTAINER="$STORAGE_CONTAINER" \
    LLM_PROVIDER="$LLM_PROVIDER" \
    MONGO_URI="@Microsoft.KeyVault(SecretUri=${KV_URI}/MONGO-URI/)" \
    JWT_SECRET="@Microsoft.KeyVault(SecretUri=${KV_URI}/JWT-SECRET/)" \
    "$LLM_KEY_SETTING"="@Microsoft.KeyVault(SecretUri=${KV_URI}/LLM-API-KEY/)" \
    AZURE_STORAGE_CONNECTION_STRING="@Microsoft.KeyVault(SecretUri=${KV_URI}/AZURE-STORAGE-CONNECTION-STRING/)" \
  --output none

# Set the startup command for the zipped repo layout (api/src/server.js).
az webapp config set \
  --name "$API_APP" \
  --resource-group "$RG" \
  --startup-file "cd api && npm start" \
  --output none

# -----------------------------------------------------------------------------
# 6. Azure Static Web Apps (Free) for Next.js Frontend
# Fallback note: If hybrid Next.js Server Components/middleware behave unreliably
# on Static Web Apps Free, deploy web/ to a second Linux App Service (F1/B1) and
# update Jenkinsfile Deploy Web stage accordingly (see README Troubleshooting).
# -----------------------------------------------------------------------------
echo "==> [6/8] Creating Azure Static Web App (Free): $SWA_NAME"
az staticwebapp create \
  --name "$SWA_NAME" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --sku Free \
  --output none

SWA_HOST="$(az staticwebapp show \
  --name "$SWA_NAME" \
  --resource-group "$RG" \
  --query defaultHostname -o tsv)"

API_URL="https://${API_APP}.azurewebsites.net"
WEB_URL="https://${SWA_HOST}"

# Configure CORS on the API and API_URL on the Web App.
az webapp config appsettings set \
  --name "$API_APP" \
  --resource-group "$RG" \
  --settings CLIENT_ORIGIN="$WEB_URL" \
  --output none

az staticwebapp appsettings set \
  --name "$SWA_NAME" \
  --resource-group "$RG" \
  --setting-names API_URL="$API_URL" NEXT_PUBLIC_API_URL="$API_URL" \
  --output none

SWA_TOKEN="$(az staticwebapp secrets list \
  --name "$SWA_NAME" \
  --resource-group "$RG" \
  --query properties.apiKey -o tsv)"

# -----------------------------------------------------------------------------
# 7. Jenkins Service Principal (scoped ONLY to this Resource Group)
# -----------------------------------------------------------------------------
echo "==> [7/8] Creating Jenkins Service Principal: $JENKINS_SP_NAME"
SP_JSON="$(az ad sp create-for-rbac \
  --name "$JENKINS_SP_NAME" \
  --role Contributor \
  --scopes "/subscriptions/${SUB_ID}/resourceGroups/${RG}" \
  --output json)"

# -----------------------------------------------------------------------------
# 8. Monthly Budget Alert ($5 USD)
# -----------------------------------------------------------------------------
echo "==> [8/8] Creating \$5 monthly budget alert"
START_DATE="$(date -u +%Y-%m-01)"
END_DATE="$(date -u -v+2y +%Y-%m-01 2>/dev/null || date -u -d '+2 years' +%Y-%m-01)"

az consumption budget create \
  --budget-name "snapnotes-monthly-5usd" \
  --amount 5 \
  --category Cost \
  --time-grain Monthly \
  --start-date "$START_DATE" \
  --end-date "$END_DATE" \
  --resource-group "$RG" \
  --notifications \
    actual_GreaterThan_80_Percent="{enabled:true,operator:GreaterThan,threshold:80,contactEmails:[\"${BUDGET_EMAIL}\"],thresholdType:Actual}" \
  --output none || echo "NOTE: Budget creation skipped (some trial/student subscriptions restrict az consumption budget). Set it in Azure Portal > Cost Management > Budgets."

echo ""
echo "============================================================================="
echo "Azure Setup Complete!"
echo "============================================================================="
echo "Resource Group:   $RG"
echo "API URL:          $API_URL"
echo "Web URL:          $WEB_URL"
echo "Key Vault:        $KEYVAULT_NAME"
echo "Storage Account:  $STORAGE_ACCOUNT (container: $STORAGE_CONTAINER)"
echo ""
echo "WARNING: Store the credentials below ONLY in Jenkins > Manage Jenkins > Credentials."
echo "Do NOT commit them to Git or paste them into chat logs."
echo "-----------------------------------------------------------------------------"
echo "azure-subscription-id : $SUB_ID"
echo "azure-sp / tenant     :"
echo "$SP_JSON"
echo "swa-deployment-token  : $SWA_TOKEN"
echo "-----------------------------------------------------------------------------"
echo "Update Jenkinsfile environment block with:"
echo "  RG       = '$RG'"
echo "  API_APP  = '$API_APP'"
echo "  SWA_NAME = '$SWA_NAME'"
