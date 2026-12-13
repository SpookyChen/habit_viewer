/** 物件鍵排序後的 JSON：相同內容必定得到相同字串（用於比對與寫檔，避免無意義的 git diff）。 */
export function canonicalJson(value: unknown, space?: number): string {
  return JSON.stringify(value, (_k, v) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v).sort()) if (v[k] !== undefined) out[k] = v[k];
      return out;
    }
    return v;
  }, space);
}
