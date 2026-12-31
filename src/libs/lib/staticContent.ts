export type SponsorRecord = {
  id: number;
  name: string;
  image?: string;
  link?: string;
  category: "Main" | "Gold" | "Silver" | "Bronze" | "Service";
  logoSize?: string;
};

export type CarRecord = {
  id: number;
  name: string;
  season: string;
  class: string;
  description: string;
  images: string[];
  stats: {
    focus: string;
    engine: string;
    weight: string;
  };
};

export type MemberRecord = {
  id: number;
  name: string;
  fieldOfStudy: string | string[];
  department: string | string[];
  position?: string | string[];
};

async function loadJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path}: ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function loadSponsors(): Promise<SponsorRecord[]> {
  const data = await loadJson<SponsorRecord[]>("/sponsor.json");
  return Array.isArray(data) ? data : [];
}

export async function loadCars(): Promise<CarRecord[]> {
  const data = await loadJson<CarRecord[]>("/CarInfo.json");
  return Array.isArray(data) ? data : [];
}

export async function loadMembers(): Promise<MemberRecord[]> {
  const data = await loadJson<MemberRecord[]>("/members.json");
  return Array.isArray(data) ? data : [];
}
