export type TargetForm = 'cto-leave' | 'wan' | 'both';

export type SignatoryRole =
  | 'certifyingOfficer'
  | 'recommendingOfficer'
  | 'approvingOfficer';

export interface SignatoryEntry {
  name: string;
  designation: string;
  form?: string;
}

export interface FormDesignations {
  ctoLeave: {
    certifyingOfficer: SignatoryEntry;
    recommendingOfficer: SignatoryEntry;
    approvingOfficer: SignatoryEntry;
  };
  wan: {
    recommendingOfficer: SignatoryEntry;
    approvingOfficer: SignatoryEntry;
  };
  updatedAt?: string;
}

export const DEFAULT_FORM_DESIGNATIONS: FormDesignations = {
  ctoLeave: {
    certifyingOfficer: {
      name: 'ATTY. CHERRY ANN S. DE LA ROSA',
      designation: 'HRMO II',
      form: 'CTO / Leave Form',
    },
    recommendingOfficer: {
      name: 'ROMMEL G. DREU',
      designation: 'Engineer III',
      form: 'CTO / Leave Form',
    },
    approvingOfficer: {
      name: 'FRANCISCO ROMEO G. ESCANDOR JR.',
      designation: 'OIC/Port Manager, BFPC/CFP',
      form: 'CTO / Leave Form',
    },
  },
  wan: {
    recommendingOfficer: {
      name: 'ENGR. ROMMEL G. DREU',
      designation: 'Signature over Printed Name',
      form: 'WAN Form',
    },
    approvingOfficer: {
      name: 'FRANCISCO ROMEO G. ESCANDOR JR.',
      designation: 'Unit Head/DM/PM',
      form: 'WAN Form',
    },
  },
};

export const FORM_OPTIONS: { value: TargetForm; label: string }[] = [
  { value: 'cto-leave', label: 'CTO / Leave Form' },
  { value: 'wan', label: 'WAN Form' },
  { value: 'both', label: 'Both CTO / Leave & WAN Forms' },
];

export const ROLE_OPTIONS_BY_FORM: Record<
  TargetForm,
  { value: SignatoryRole; label: string }[]
> = {
  'cto-leave': [
    {
      value: 'certifyingOfficer',
      label: '7(a) Certifying Officer (Admin./Personnel Officer)',
    },
    { value: 'recommendingOfficer', label: '7(b) Recommending Officer' },
    { value: 'approvingOfficer', label: '7(c) Approving Officer' },
  ],
  wan: [
    {
      value: 'recommendingOfficer',
      label: "Supervisor's Certification (Recommending Approval)",
    },
    { value: 'approvingOfficer', label: 'Approved By (Approving Officer)' },
  ],
  both: [
    {
      value: 'recommendingOfficer',
      label: 'Recommending Officer / Supervisor (Applies to both)',
    },
    {
      value: 'approvingOfficer',
      label: 'Approving Officer (Applies to both)',
    },
  ],
};

function resolveEntry(
  raw: Partial<SignatoryEntry> | undefined,
  fallback: SignatoryEntry
): SignatoryEntry {
  const name = typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim() : fallback.name;
  const designation =
    typeof raw?.designation === 'string' && raw.designation.trim()
      ? raw.designation.trim()
      : fallback.designation;
  return {
    name,
    designation,
    form: raw?.form || fallback.form,
  };
}

export function resolveFormDesignations(raw?: unknown): FormDesignations {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Partial<FormDesignations>;

  return {
    ctoLeave: {
      certifyingOfficer: resolveEntry(
        data.ctoLeave?.certifyingOfficer,
        DEFAULT_FORM_DESIGNATIONS.ctoLeave.certifyingOfficer
      ),
      recommendingOfficer: resolveEntry(
        data.ctoLeave?.recommendingOfficer,
        DEFAULT_FORM_DESIGNATIONS.ctoLeave.recommendingOfficer
      ),
      approvingOfficer: resolveEntry(
        data.ctoLeave?.approvingOfficer,
        DEFAULT_FORM_DESIGNATIONS.ctoLeave.approvingOfficer
      ),
    },
    wan: {
      recommendingOfficer: resolveEntry(
        data.wan?.recommendingOfficer,
        DEFAULT_FORM_DESIGNATIONS.wan.recommendingOfficer
      ),
      approvingOfficer: resolveEntry(
        data.wan?.approvingOfficer,
        DEFAULT_FORM_DESIGNATIONS.wan.approvingOfficer
      ),
    },
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
  };
}
