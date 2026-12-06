/** Coarse, explicitly selected country sharing. Never reads GPS, timezone, or IP location. */
const countryCodes =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );
export const countries = new Set(countryCodes);

const key = "gopher-activity-country";
const listeners = new Set<() => void>();

function previouslyChosen(): string {
  try {
    const value = globalThis.localStorage.getItem(key) ?? "";
    return countries.has(value) ? value : "";
  } catch {
    return "";
  }
}
let choice = previouslyChosen();

export function activityCountry(): string {
  return choice;
}

export function setActivityCountry(value: string): void {
  choice = countries.has(value) ? value : "";
  try {
    if (choice) globalThis.localStorage.setItem(key, choice);
    else globalThis.localStorage.removeItem(key);
  } catch {
    // The only copy of the preference can live just in this tab.
  }
  for (const listener of listeners) listener();
}

export function subscribeActivityCountry(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
