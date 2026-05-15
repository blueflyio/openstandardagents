type WellKnownOssa = {
    version: string;
    spec?: string;
    schemas: Record<string, string>;
    openapi?: Record<string, string>;
};
declare function loadWellKnownFromRepo(repoRoot: string): Promise<WellKnownOssa>;
declare function fetchWellKnown(origin: string): Promise<WellKnownOssa>;

export { type WellKnownOssa, fetchWellKnown, loadWellKnownFromRepo };
