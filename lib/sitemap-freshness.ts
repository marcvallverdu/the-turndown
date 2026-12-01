type DatedRecord = {
  updated_at?: string | Date | null;
  created_at?: string | Date | null;
};

/** Collection content changes when either its editorial record or a listed hotel changes. */
export function collectionLastModified(parent: DatedRecord, hotels: DatedRecord[]): Date | undefined {
  const timestamps = [parent, ...hotels].flatMap((record) => {
    // Prefer a valid editorial modification date, falling back only to its creation date.
    for (const value of [record.updated_at, record.created_at]) {
      if (!value) continue;
      const time = new Date(value).getTime();
      if (Number.isFinite(time)) return [time];
    }
    return [];
  });
  return timestamps.length ? new Date(Math.max(...timestamps)) : undefined;
}
