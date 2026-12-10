/** Optional helper: typed JSON serde for a `type: "string"` field. `serde: jsonSerde<string[]>()` */
export const jsonSerde = <T>() => ({
    write: (data: T) => JSON.stringify(data),
    read: (data: string) => JSON.parse(data) as T,
});