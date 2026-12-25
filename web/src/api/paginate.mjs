// Scan sequential contract ids in batches until a whole batch is
// confirmed missing on chain, so records past any fixed cap appear.
// A network or RPC failure is not a missing record: it is retried
// once, and if it still fails the result is flagged incomplete so
// the UI can warn instead of showing a list that looks complete.
const isNotFound = e => /Error\(Contract, #(8|9)\)|OrderNotFound|PaymentNotFound/.test(String(e?.message || e));
export async function scanAll(readOne, batchSize = 10, cap = 1000) {
  const out = [];
  let incomplete = false;
  for (let start = 1; start <= cap; start += batchSize) {
    const ids = Array.from({ length: Math.min(batchSize, cap - start + 1) }, (_, i) => start + i);
    const batch = await Promise.allSettled(ids.map(async id => {
      try { return await readOne(id); }
      catch (e) { if (isNotFound(e)) throw e; return readOne(id); }
    }));
    let missing = 0;
    batch.forEach((r, i) => {
      if (r.status === 'fulfilled') out.push({ id: ids[i], value: r.value });
      else if (isNotFound(r.reason)) missing++;
      else incomplete = true;
    });
    if (missing === ids.length) break;
    if (missing + batch.filter(r => r.status === 'rejected').length === ids.length && incomplete) break;
  }
  out.incomplete = incomplete;
  return out;
}
