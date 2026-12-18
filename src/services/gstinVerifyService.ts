import { getProductionApiUrl } from './apiConfig';

export interface GstinVerificationResult {
  success: boolean;
  valid: boolean;
  checksumValid?: boolean;
  gstin?: string;
  stateCode?: string;
  stateName?: string;
  pan?: string;
  constitution?: string;
  entitySerial?: string;
  taxTreatmentVsKogniti?: string;
  itcEligible?: boolean;
  source?: string;
  sourceLabel?: string;
  legalName?: string;
  tradeName?: string;
  authorisedSignatory?: string;
  status?: string;
  taxpayerType?: string;
  registrationDate?: string;
  cancellationDate?: string;
  centerJurisdiction?: string;
  stateJurisdiction?: string;
  address?: string;
  cin?: string;
  businessNature?: string[];
  verifiedOrdersCount?: number;
  verifiedKognitiPartner?: boolean;
  gspConfigured?: boolean;
  error?: string;
}

class GstinVerifyService {
  async verifyGstin(gstin: string): Promise<GstinVerificationResult> {
    const clean = gstin.replace(/\s+/g, '').toUpperCase();
    try {
      const url = getProductionApiUrl('/api/gstin-verify.php');
      const res = await fetch(`${url}?action=verify&gstin=${encodeURIComponent(clean)}&_t=${Date.now()}`);
      if (res.ok) {
        return await res.json();
      }
    } catch {}
    return {
      success: false,
      valid: false,
      gstin: clean,
      error: 'Unable to reach GSTIN verification service right now. Please try again.',
    };
  }

  async getAdminSettings(): Promise<{
    success: boolean;
    gspConfigured: boolean;
    apisetuClientId?: string;
    apisetuApiKeyMasked?: string;
    gstinCheckApiKeyMasked?: string;
    appyflowKeyMasked?: string;
  } | null> {
    try {
      const url = getProductionApiUrl('/api/gstin-verify.php');
      const res = await fetch(`${url}?action=settings&admin_role=super_admin&_t=${Date.now()}`, {
        headers: { 'X-Admin-Role': 'super_admin' },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async saveAdminSettings(payload: {
    apisetuClientId?: string;
    apisetuApiKey?: string;
    gstinCheckApiKey?: string;
    appyflowKey?: string;
  }): Promise<{ success: boolean; gspConfigured?: boolean; message?: string; error?: string }> {
    try {
      const url = getProductionApiUrl('/api/gstin-verify.php');
      const res = await fetch(`${url}?action=save_settings&admin_role=super_admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Admin-Role': 'super_admin' },
        body: JSON.stringify(payload),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to save live GSTN settings' };
    }
  }
}

export const gstinVerifyService = new GstinVerifyService();
