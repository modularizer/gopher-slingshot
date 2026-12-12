/** The creator pack cannot write arbitrary constants. Only existing lobby settings are accepted. */
const choices = {
  difficulty: ["easy", "medium", "hard", "expert"],
  rounds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  shotMode: ["both", "launch", "dig"],
  compassAllowed: [true, false],
  blind: [true, false],
  turnSeconds: [0, 15, 30, 60, 90, 120],
  roundGlobeMode: ["sequential", "simultaneous"],
  toleranceDegrees: [0, 0.5, 1, 2, 3],
} as const;
const delays = {
  globeSeconds: [1, 3, 5, 10, 15, 30],
  podiumSeconds: ["auto", 2, 5, 10, 15, 30, 60],
} as const;
const places = {
  target: ["full", "name", "pano"],
  origin: ["full", "name"],
} as const;

type Options = Record<string, readonly (number | string | boolean)[]>;
type Defaults<T extends Options> = { -readonly [K in keyof T]?: T[K][number] };
export type PackGameplaySettings = Defaults<typeof choices> & {
  resultDelays?: Defaults<typeof delays>;
  placeDisplay?: Defaults<typeof places>;
};

function object(input: unknown, where: string): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error(where + " must be an object");
  return input as Record<string, unknown>;
}

function validate(input: Record<string, unknown>, options: Options, where: string) {
  for (const [key, value] of Object.entries(input))
    if (!Object.hasOwn(options, key) || !options[key]?.some((choice) => choice === value))
      throw Error("Invalid " + where + " setting: " + key);
}

function optionalGroup<T extends Options>(
  input: unknown,
  options: T,
  label: string,
): Defaults<T> | undefined {
  if (input === undefined) return undefined;
  const values = object(input, label);
  validate(values, options, label);
  if (Object.keys(values).length === 0) throw Error(label + " must set at least one option");
  return values as Defaults<T>;
}

export function parseGameplaySettings(input: unknown): PackGameplaySettings | undefined {
  if (input === undefined) return undefined;
  const { resultDelays, placeDisplay, ...values } = object(input, "Pack settings");
  if (Object.keys(values).length === 0 && resultDelays === undefined && placeDisplay === undefined)
    throw Error("Pack settings must not be empty");
  validate(values, choices, "gameplay");
  const timing = optionalGroup(resultDelays, delays, "resultDelays");
  const display = optionalGroup(placeDisplay, places, "placeDisplay");
  return {
    ...(values as Defaults<typeof choices>),
    ...(timing && { resultDelays: timing }),
    ...(display && { placeDisplay: display }),
  };
}

export function mergeGameplaySettings(
  ...layers: (PackGameplaySettings | undefined)[]
): PackGameplaySettings {
  return layers.reduce<PackGameplaySettings>((base, layer) => {
    if (!layer) return base;
    return {
      ...base,
      ...layer,
      ...(layer.resultDelays && { resultDelays: { ...base.resultDelays, ...layer.resultDelays } }),
      ...(layer.placeDisplay && { placeDisplay: { ...base.placeDisplay, ...layer.placeDisplay } }),
    };
  }, {});
}
