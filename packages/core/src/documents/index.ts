export const DOCUMENT_CATEGORIES = ["id_proof", "contract", "other"] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

/** Papers staff usually hand in, picked from a list. The English name is stored as the title. */
export const DOCUMENT_TYPES = [
  { id: "aadhaar", en: "Aadhaar card", category: "id_proof" },
  { id: "pan", en: "PAN card", category: "id_proof" },
  { id: "driving_licence", en: "Driving licence", category: "id_proof" },
  { id: "passport", en: "Passport", category: "id_proof" },
  { id: "voter_id", en: "Voter ID", category: "id_proof" },
  { id: "ration_card", en: "Ration card", category: "id_proof" },
  { id: "address_proof", en: "Address proof", category: "id_proof" },
  { id: "bank_passbook", en: "Bank passbook / cancelled cheque", category: "other" },
  { id: "photo", en: "Passport-size photo", category: "other" },
  { id: "education", en: "Education certificate", category: "other" },
  { id: "employment_contract", en: "Employment contract", category: "contract" },
  { id: "offer_letter", en: "Offer / appointment letter", category: "contract" },
  { id: "nda", en: "Confidentiality agreement (NDA)", category: "contract" },
  { id: "other", en: "Other", category: "other" },
] as const satisfies readonly { id: string; en: string; category: DocumentCategory }[];
export type DocumentTypeId = (typeof DOCUMENT_TYPES)[number]["id"];

/** The listed type a stored title stands for ("Aadhaar card" → aadhaar), if any. */
export const documentTypeOf = (title: string) =>
  DOCUMENT_TYPES.find((d) => d.id !== "other" && d.en.toLowerCase() === title.trim().toLowerCase());

/** PDFs and photos only, up to 10 MB. */
export const DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export type DocumentView = {
  id: string;
  title: string;
  category: DocumentCategory;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote: string | null;
  createdAt: string;
};

/** Admin Documents section: everyone's documents grouped by person. */
export type DocumentPerson = {
  userId: string;
  name: string;
  designation: string | null;
  pending: number;
  documents: { id: string; title: string; status: DocumentView["status"] }[];
};
export type DocumentPeopleResponse = { people: DocumentPerson[]; counts: { pending: number; withDocuments: number; all: number } };

export type DocumentReviewInput = { approve: boolean; note?: string };
