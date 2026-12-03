type LayingObservation = {
  date: string;
  species: string;
  batchId: string | null;
  locationId: string | null;
  totalCollected: number;
  birdsAtStart: number | null;
};

export function summarizeLayingObservations(rows: LayingObservation[]) {
  const dates = new Map<string, { total: number; groups: Map<string, number | null> }>();
  for (const row of rows) {
    const day = dates.get(row.date) ?? { total: 0, groups: new Map() };
    day.total += row.totalCollected;
    const group = JSON.stringify([row.species, row.batchId, row.locationId]);
    const previous = day.groups.get(group);
    const count = row.locationId && row.birdsAtStart && row.birdsAtStart > 0 ? row.birdsAtStart : null;
    day.groups.set(group, previous === undefined || previous === count ? count : null);
    dates.set(row.date, day);
  }

  let eggs = 0;
  let birdDays = 0;
  let hasAllCounts = dates.size > 0;
  const series = [...dates.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => {
    const counts = [...day.groups.values()];
    const measured = counts.every((count) => count !== null);
    const birds = counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
    const rate = measured && birds > 0 ? Number((day.total * 100 / birds).toFixed(2)) : null;
    if (rate === null) hasAllCounts = false;
    eggs += day.total;
    birdDays += birds;
    return { date, total: day.total, rate };
  });

  return {
    series,
    rate: hasAllCounts && birdDays > 0 ? Number((eggs * 100 / birdDays).toFixed(2)) : null,
  };
}
