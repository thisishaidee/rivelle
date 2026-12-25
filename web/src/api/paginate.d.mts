export declare function scanAll<T>(readOne: (id: number) => Promise<T>, batchSize?: number, cap?: number): Promise<{ id: number; value: T }[] & { incomplete?: boolean }>;
