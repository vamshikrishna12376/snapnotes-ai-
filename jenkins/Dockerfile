# Custom Jenkins image with Node.js 20 LTS, npm, zip, and Azure CLI preinstalled.
# Based on official Jenkins LTS (JDK 17).
FROM jenkins/jenkins:lts-jdk17

USER root

# Install base tools and zip.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      gnupg \
      lsb-release \
      apt-transport-https \
      zip \
      unzip \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install Node.js 20 LTS (NodeSource) with curl retries for flaky networks.
RUN mkdir -p /etc/apt/keyrings \
    && curl --retry 5 --retry-delay 3 --retry-all-errors -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
      | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_20.x nodistro main" \
      > /etc/apt/sources.list.d/nodesource.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends nodejs \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install Azure CLI with curl retries.
RUN curl --retry 5 --retry-delay 3 --retry-all-errors -sL https://aka.ms/InstallAzureCLIDeb | bash \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Preinstall required Jenkins plugins listed in plugins.txt.
COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt

# Always drop back to the non-root jenkins user for security.
USER jenkins
