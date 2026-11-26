export interface FreeModelEntry {
  id: string;
  name: string;
  isFree?: boolean;
}

export interface FreeModelsDetectionResult {
  pricingSupported: boolean;
  totalCount: number;
  freeCount: number;
  freeModelIds: Set<string>;
  models: FreeModelEntry[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Evaluate an OpenRouter-style pricing object strictly without guessing.
 * Returns null if pricing metadata is missing or malformed; otherwise returns
 * whether every numeric pricing field present equals zero.
 */
function evaluatePricingObject(pricing: unknown): { valid: boolean; isFree: boolean } {
  if (!isPlainObject(pricing)) {
    return { valid: false, isFree: false };
  }
  const entries = Object.entries(pricing);
  if (entries.length === 0) {
    return { valid: false, isFree: false };
  }

  let hasNumericField = false;
  let allZero = true;

  for (const [, rawVal] of entries) {
    if (typeof rawVal === 'number') {
      if (!Number.isFinite(rawVal)) {
        return { valid: false, isFree: false };
      }
      hasNumericField = true;
      if (rawVal !== 0) {
        allZero = false;
      }
      continue;
    }

    if (typeof rawVal === 'string') {
      const trimmed = rawVal.trim();
      if (trimmed.length === 0) {
        return { valid: false, isFree: false };
      }
      const num = Number(trimmed);
      if (!Number.isFinite(num)) {
        return { valid: false, isFree: false };
      }
      hasNumericField = true;
      if (num !== 0) {
        allZero = false;
      }
      continue;
    }

    return { valid: false, isFree: false };
  }

  if (!hasNumericField) {
    return { valid: false, isFree: false };
  }

  return { valid: true, isFree: allZero };
}

/**
 * Pure, side-effect-free free-model detector for provider /models responses.
 * Never infers free status from model names or hardcoded model lists.
 */
export function detectFreeModels(
  providerType: 'ollama' | 'openai_compatible',
  rawModelsResponse: unknown
): FreeModelsDetectionResult {
  if (providerType === 'ollama') {
    const rawList = isPlainObject(rawModelsResponse) && Array.isArray(rawModelsResponse.models)
      ? rawModelsResponse.models
      : [];
    const models: FreeModelEntry[] = rawList
      .filter(isPlainObject)
      .map((m) => {
        const id = String(m.name ?? m.model ?? '').trim();
        return { id, name: id };
      })
      .filter((m) => m.id.length > 0);

    return {
      pricingSupported: false,
      totalCount: models.length,
      freeCount: 0,
      freeModelIds: new Set<string>(),
      models,
    };
  }

  const rawList: unknown[] = Array.isArray(rawModelsResponse)
    ? rawModelsResponse
    : isPlainObject(rawModelsResponse) && Array.isArray(rawModelsResponse.data)
      ? rawModelsResponse.data
      : isPlainObject(rawModelsResponse) && Array.isArray(rawModelsResponse.models)
        ? rawModelsResponse.models
        : [];

  let pricingSupported = false;
  const parsedItems: Array<{ id: string; name: string; pricingState: { valid: boolean; isFree: boolean } }> = [];

  for (const item of rawList) {
    if (!isPlainObject(item)) continue;
    const id = String(item.id ?? item.model ?? item.name ?? '').trim();
    if (!id) continue;
    const name = String(item.name ?? item.id ?? item.model ?? '').trim() || id;
    const pricingState = evaluatePricingObject(item.pricing);
    if (pricingState.valid) {
      pricingSupported = true;
    }
    parsedItems.push({ id, name, pricingState });
  }

  const freeModelIds = new Set<string>();
  const models: FreeModelEntry[] = parsedItems.map((entry) => {
    if (!pricingSupported) {
      return { id: entry.id, name: entry.name };
    }
    const isFree = entry.pricingState.valid && entry.pricingState.isFree;
    if (isFree) {
      freeModelIds.add(entry.id);
    }
    return { id: entry.id, name: entry.name, isFree };
  });

  return {
    pricingSupported,
    totalCount: models.length,
    freeCount: freeModelIds.size,
    freeModelIds,
    models,
  };
}
