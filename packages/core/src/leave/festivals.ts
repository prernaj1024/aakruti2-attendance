/**
 * Major Indian festivals, shown on the holiday calendar so the admin can make
 * them paid holidays in one tap. They are NOT holidays until the admin adds them.
 *
 * Dates follow the central-government holiday lists. Festivals set by the moon
 * (Eid, Bakri Id, Muharram) can move by a day — check closer to the date.
 */
export type Festival = { date: string; name: string; nameHi: string; moon?: boolean };

const F = (date: string, name: string, nameHi: string, moon = false): Festival => ({ date, name, nameHi, ...(moon ? { moon } : {}) });

export const FESTIVALS: Record<string, Festival[]> = {
  "2026": [
    F("2026-01-14", "Makar Sankranti", "मकर संक्रांति"),
    F("2026-02-15", "Maha Shivratri", "महाशिवरात्रि"),
    F("2026-03-04", "Holi", "होली"),
    F("2026-03-19", "Gudi Padwa", "गुड़ी पड़वा"),
    F("2026-03-21", "Id-ul-Fitr", "ईद-उल-फ़ितर", true),
    F("2026-03-26", "Ram Navami", "राम नवमी"),
    F("2026-04-03", "Good Friday", "गुड फ़्राइडे"),
    F("2026-05-27", "Bakri Id (Id-ul-Zuha)", "बकरी ईद", true),
    F("2026-06-26", "Muharram", "मुहर्रम", true),
    F("2026-08-28", "Raksha Bandhan", "रक्षा बंधन"),
    F("2026-09-04", "Janmashtami", "जन्माष्टमी"),
    F("2026-09-14", "Ganesh Chaturthi", "गणेश चतुर्थी"),
    F("2026-10-20", "Dussehra", "दशहरा"),
    F("2026-11-08", "Diwali", "दिवाली"),
    F("2026-11-24", "Guru Nanak Jayanti", "गुरु नानक जयंती"),
    F("2026-12-25", "Christmas", "क्रिसमस"),
  ],
  "2027": [
    F("2027-01-14", "Makar Sankranti", "मकर संक्रांति"),
    F("2027-03-06", "Maha Shivratri", "महाशिवरात्रि"),
    F("2027-03-10", "Id-ul-Fitr", "ईद-उल-फ़ितर", true),
    F("2027-03-22", "Holi", "होली"),
    F("2027-03-26", "Good Friday", "गुड फ़्राइडे"),
    F("2027-04-07", "Gudi Padwa", "गुड़ी पड़वा"),
    F("2027-04-15", "Ram Navami", "राम नवमी"),
    F("2027-05-17", "Bakri Id (Id-ul-Zuha)", "बकरी ईद", true),
    F("2027-06-16", "Muharram", "मुहर्रम", true),
    F("2027-08-17", "Raksha Bandhan", "रक्षा बंधन"),
    F("2027-08-25", "Janmashtami", "जन्माष्टमी"),
    F("2027-09-04", "Ganesh Chaturthi", "गणेश चतुर्थी"),
    F("2027-10-09", "Dussehra", "दशहरा"),
    F("2027-10-29", "Diwali", "दिवाली"),
    F("2027-11-14", "Guru Nanak Jayanti", "गुरु नानक जयंती"),
    F("2027-12-25", "Christmas", "क्रिसमस"),
  ],
};
