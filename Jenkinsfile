// SnapNotes AI — Declarative Jenkins Pipeline (Multibranch Pipeline)
// Feature branches / PRs run stages 1–4 only (checkout, install, lint/test, package).
// Commits on `main` also deploy the changed app(s) to Azure and run the smoke test.
pipeline {
  agent any

  options {
    timestamps()
    disableConcurrentBuilds()
    timeout(time: 30, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '10'))
  }

  // Local Jenkins cannot receive GitHub webhooks directly, so poll every 5 minutes.
  triggers {
    pollSCM('H/5 * * * *')
  }

  environment {
    NODE_ENV = 'test'
    // Update these to match the resource names printed by infra/azure-setup.sh
    RG       = 'snapnotes-rg'
    API_APP  = 'snapnotes-api'
    SWA_NAME = 'snapnotes-web'
  }

  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }

    stage('Install') {
      parallel {
        stage('Install API') {
          steps {
            dir('api') {
              sh 'npm ci --no-audit --no-fund'
            }
          }
        }
        stage('Install Web') {
          steps {
            dir('web') {
              sh 'npm ci --no-audit --no-fund'
            }
          }
        }
      }
    }

    stage('Lint & Test') {
      parallel {
        stage('Test API') {
          environment {
            MONGOMS_VERSION      = '7.0.14'
            MONGOMS_DOWNLOAD_DIR = '/var/jenkins_home/.cache/mongodb-binaries'
          }
          steps {
            dir('api') {
              // Warm the MongoDB binary cache in a single process before Jest runs,
              // so test suites never race each other or hit the hook timeout.
              sh '''
                mkdir -p "$MONGOMS_DOWNLOAD_DIR"
                rm -f "$MONGOMS_DOWNLOAD_DIR"/*.lock "$MONGOMS_DOWNLOAD_DIR"/*.downloading
                node -e "
                  const { MongoMemoryServer } = require('mongodb-memory-server');
                  const binary = process.platform === 'linux' && process.arch === 'arm64'
                    ? { version: process.env.MONGOMS_VERSION, os: { os: 'linux', dist: 'ubuntu', release: '22.04' } }
                    : undefined;
                  MongoMemoryServer.create(binary ? { binary } : undefined).then(s => s.stop());
                "
              '''
              sh 'npm run test:ci'
            }
          }
          post {
            always {
              junit allowEmptyResults: true, testResults: 'api/junit.xml'
            }
          }
        }
        stage('Lint & Build Web') {
          environment {
            NODE_ENV = 'production'
          }
          steps {
            dir('web') {
              sh 'npm run lint'
              sh 'npm run build'
            }
          }
        }
      }
    }

    stage('Package API') {
      steps {
        sh '''
          rm -f api.zip
          zip -r api.zip api \
            -x "api/node_modules/*" \
            -x "api/tests/*" \
            -x "api/.env" \
            -x "api/.env.*" \
            -x "api/uploads/*" \
            -x "api/junit.xml"
        '''
        archiveArtifacts artifacts: 'api.zip', fingerprint: true
      }
    }

    stage('Deploy API') {
      when {
        allOf {
          branch 'main'
          changeset 'api/**'
        }
      }
      steps {
        withCredentials([
          usernamePassword(
            credentialsId: 'azure-sp',
            usernameVariable: 'AZURE_CLIENT_ID',
            passwordVariable: 'AZURE_CLIENT_SECRET'
          ),
          string(credentialsId: 'azure-tenant-id', variable: 'AZURE_TENANT_ID'),
          string(credentialsId: 'azure-subscription-id', variable: 'AZURE_SUBSCRIPTION_ID')
        ]) {
          sh '''
            set +x
            trap 'az logout >/dev/null 2>&1 || true' EXIT

            az login --service-principal \
              --username "$AZURE_CLIENT_ID" \
              --password "$AZURE_CLIENT_SECRET" \
              --tenant "$AZURE_TENANT_ID" \
              --output none

            az account set --subscription "$AZURE_SUBSCRIPTION_ID"

            az webapp deploy \
              --resource-group "$RG" \
              --name "$API_APP" \
              --src-path api.zip \
              --type zip \
              --clean true
          '''
        }
      }
    }

    stage('Deploy Web') {
      when {
        allOf {
          branch 'main'
          changeset 'web/**'
        }
      }
      steps {
        withCredentials([
          string(credentialsId: 'swa-deployment-token', variable: 'SWA_TOKEN')
        ]) {
          sh '''
            set +x
            npx --yes @azure/static-web-apps-cli deploy ./web \
              --deployment-token "$SWA_TOKEN" \
              --env production
          '''
        }
      }
    }

    stage('Smoke test') {
      when {
        branch 'main'
      }
      steps {
        sh '''
          HEALTH_URL="https://${API_APP}.azurewebsites.net/api/health"
          echo "Checking API health at ${HEALTH_URL}"

          for attempt in $(seq 1 10); do
            STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$HEALTH_URL" || true)
            echo "Attempt ${attempt}/10 -> HTTP ${STATUS}"
            if [ "$STATUS" = "200" ]; then
              echo "Smoke test passed!"
              exit 0
            fi
            sleep 15
          done

          echo "Smoke test failed: ${HEALTH_URL} did not return HTTP 200 after 10 attempts."
          exit 1
        '''
      }
    }
  }

  post {
    always {
      cleanWs()
    }
    failure {
      echo 'Build failed'
    }
    success {
      echo 'Deployed'
    }
  }
}
