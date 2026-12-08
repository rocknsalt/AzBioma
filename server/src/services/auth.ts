import { ConfidentialClientApplication } from '@azure/msal-node';
import fs from 'fs';
import path from 'path';
import { getSettings, getCurrentTenant } from './settingsStore';

// Tokens are cached per tenant — a token issued for one tenant must never be
// served to a request running for another.
type CachedToken = { token: string; expiresOn: number };
const azureTokens = new Map<string, CachedToken>();
const graphTokens = new Map<string, CachedToken>();

/**
 * Builds an MSAL confidential client with EXACTLY ONE credential.
 *
 * Azure AD rejects a confidential client that is created with more than one
 * credential (or with an empty one) — hence the "Client credential ... must not
 * be empty when creating a confidential client. An application should at most
 * have one credential" error. We therefore pick a single credential in priority
 * order and never pass an empty private key.
 *
 * Priority:
 *   1. Client secret (most reliable for app-only tokens in Node).
 *   2. Certificate file containing a PEM private key (+ thumbprint).
 *
 * NOTE: a certificate *thumbprint alone* (Windows certificate store) cannot be
 * used by MSAL-node — it needs the actual private key. Thumbprint-only auth
 * still works for the Az PowerShell scripts (they use the cert store), but for
 * the Resource Graph / Microsoft Graph REST tokens acquired here you must
 * supply a client secret or a PEM certificate file.
 */
function buildMsalClient(): ConfidentialClientApplication | null {
  const settings = getSettings();
  if (!settings.tenantId || !settings.clientId) return null;

  const authority = `https://login.microsoftonline.com/${settings.tenantId}`;

  // 1. Client secret
  if (settings.clientSecret) {
    return new ConfidentialClientApplication({
      auth: { clientId: settings.clientId, authority, clientSecret: settings.clientSecret },
    });
  }

  // 2. Certificate file with a PEM private key
  if (settings.certificatePath) {
    const certPath = path.resolve(settings.certificatePath);
    if (fs.existsSync(certPath)) {
      const content = fs.readFileSync(certPath, 'utf-8');
      if (content.includes('PRIVATE KEY')) {
        return new ConfidentialClientApplication({
          auth: {
            clientId: settings.clientId,
            authority,
            clientCertificate: {
              thumbprint: settings.certificateThumbprint || '',
              privateKey: content,
            },
          },
        });
      }
    }
  }

  return null;
}

const NO_CREDENTIAL_MESSAGE =
  'No usable credential for token acquisition. Provide a Client Secret, or a ' +
  'certificate file (.pem) containing the private key. A certificate thumbprint ' +
  'alone (Windows cert store) cannot be used for Resource Graph / Graph tokens.';

export async function getAzureManagementToken(): Promise<string> {
  const tenantKey = getCurrentTenant().key;
  const cachedAzureToken = azureTokens.get(tenantKey);
  if (cachedAzureToken && cachedAzureToken.expiresOn > Date.now() + 60000) {
    return cachedAzureToken.token;
  }

  const client = buildMsalClient();
  if (!client) {
    const s = getSettings();
    if (!s.tenantId || !s.clientId) {
      throw new Error('MSAL client not configured — set Tenant ID and Client ID first.');
    }
    throw new Error(NO_CREDENTIAL_MESSAGE);
  }

  const result = await client.acquireTokenByClientCredential({
    scopes: ['https://management.azure.com/.default'],
  });

  if (!result?.accessToken) {
    throw new Error('Failed to acquire Azure Management token');
  }

  azureTokens.set(tenantKey, {
    token: result.accessToken,
    expiresOn: result.expiresOn?.getTime() || Date.now() + 3600000,
  });

  return result.accessToken;
}

export async function getGraphToken(): Promise<string> {
  const tenantKey = getCurrentTenant().key;
  const cachedGraphToken = graphTokens.get(tenantKey);
  if (cachedGraphToken && cachedGraphToken.expiresOn > Date.now() + 60000) {
    return cachedGraphToken.token;
  }

  const client = buildMsalClient();
  if (!client) {
    const s = getSettings();
    if (!s.tenantId || !s.clientId) {
      throw new Error('MSAL client not configured — set Tenant ID and Client ID first.');
    }
    throw new Error(NO_CREDENTIAL_MESSAGE);
  }

  const result = await client.acquireTokenByClientCredential({
    scopes: ['https://graph.microsoft.com/.default'],
  });

  if (!result?.accessToken) {
    throw new Error('Failed to acquire Microsoft Graph token');
  }

  graphTokens.set(tenantKey, {
    token: result.accessToken,
    expiresOn: result.expiresOn?.getTime() || Date.now() + 3600000,
  });

  return result.accessToken;
}

/** Drops cached tokens for the current tenant (e.g. after its credentials change). */
export function resetAuthCache(): void {
  const tenantKey = getCurrentTenant().key;
  azureTokens.delete(tenantKey);
  graphTokens.delete(tenantKey);
}
