export type OrganizationProfile = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
};

export type ProfileForm = {
  name: string;
  description: string;
  website: string;
  email: string;
  phone: string;
};

/** Narrowing seguro del payload de `useOrganization` (viene tipado como Record). */
export function isOrganizationProfile(value: unknown): value is OrganizationProfile {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'string' && typeof row.name === 'string' && typeof row.slug === 'string';
}

export function profileFromOrg(org: OrganizationProfile): ProfileForm {
  return {
    name: org.name,
    description: org.description ?? '',
    website: org.website ?? '',
    email: org.email ?? '',
    phone: org.phone ?? '',
  };
}
