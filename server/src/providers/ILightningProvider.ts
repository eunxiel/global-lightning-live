import {
  NormalizedStrike,
  ProviderFetchParams,
  ProviderVerificationResult,
} from '../types/lightning.js';

export interface ILightningProvider {
  readonly name: string;
  readonly isDemo: boolean;
  verify(): Promise<ProviderVerificationResult>;
  fetchStrikes(params?: ProviderFetchParams): Promise<{
    strikes: NormalizedStrike[];
    rateLimitMinute?: number | null;
    costTokens?: number | null;
    costMultiplier?: string | null;
  }>;
}
