// Civil dates only: no assertion of availability or shared timezone.
export function crossEventConflicts(rows) {
  const valid = rows.filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start)
    .map(r => ({...r, a: Date.parse(r.date + 'T00:00:00Z') / 60000 + r.start, b: Date.parse(r.date + 'T00:00:00Z') / 60000 + r.end}))
    .filter(r => Number.isFinite(r.a)).sort((a,b) => a.a-b.a);
  const conflicts = new Set();
  for (let i=0;i<valid.length;i++) {
    for(let j=i+1;j<valid.length && valid[j].a<valid[i].b;j++) {
      if(valid[i].eventId!==valid[j].eventId) { conflicts.add(valid[i].key); conflicts.add(valid[j].key); }
    }
  }
  return conflicts;
}
