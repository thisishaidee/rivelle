// Scan sequential contract ids in batches until a whole batch misses,
// so records past any fixed cap still appear. Cap is a safety bound
// against a runaway loop, far above demo scale.
export async function scanAll(readOne, batchSize = 10, cap = 1000) {
  const out = [];
  for (let start = 1; start <= cap; start += batchSize) {
    const ids = Array.from({ length: Math.min(batchSize, cap - start + 1) }, (_, i) => start + i);
    const batch = await Promise.allSettled(ids.map(id => readOne(id)));
    let misses = 0;
    batch.forEach((r, i) => {
      if (r.status === 'fulfilled') out.push({ id: ids[i], value: r.value });
      else misses++;
    });
    if (misses === ids.length) break;
  }
  return out;
}
