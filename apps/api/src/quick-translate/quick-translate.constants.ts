// Injection token for the factory-provided QuickTranslateAvailability
// (see quick-translate.module.ts / quick-translate.env.ts). A plain symbol
// rather than the class-as-token pattern, since the provided value is a
// plain data object, not a class instance.
export const QUICK_TRANSLATE_AVAILABILITY = Symbol("QUICK_TRANSLATE_AVAILABILITY");
