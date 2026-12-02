export const APP = {
  district_ta: "ஈரோடு மேற்கு",
  district_en: "Erode West",
  constituency_ta: "பவானிசாகர்",
  constituency_en: "Bhavanisagar",
  panchayat_ta: "அரியப்பம்பாளையம்",
  panchayat_en: "Ariyappampalayam",
  emailDomain: "ariyappampalayam.tvk",
} as const;

export interface SeedZone {
  key: number;
  name_ta: string;
  name_en: string;
  incharge_name_ta: string;
  incharge_name_en: string;
  incharge_phone: string | null;
  ward_numbers: number[];
}

export const seedZones: SeedZone[] = [
  {
    key: 1,
    name_ta: "மண்டலம் 1",
    name_en: "Zone 1",
    incharge_name_ta: "சதீஸ்குமார்",
    incharge_name_en: "Sathishkumar",
    incharge_phone: "9597562286",
    ward_numbers: [1, 2],
  },
  {
    key: 2,
    name_ta: "மண்டலம் 2",
    name_en: "Zone 2",
    incharge_name_ta: "வினோத்",
    incharge_name_en: "Vinoth",
    incharge_phone: "9597427949",
    ward_numbers: [3, 4],
  },
  {
    key: 3,
    name_ta: "மண்டலம் 3",
    name_en: "Zone 3",
    incharge_name_ta: "குணா",
    incharge_name_en: "Guna",
    incharge_phone: "6374882850",
    ward_numbers: [7, 8],
  },
  {
    key: 4,
    name_ta: "மண்டலம் 4",
    name_en: "Zone 4",
    incharge_name_ta: "ரவி",
    incharge_name_en: "Ravi",
    incharge_phone: "9750034470",
    ward_numbers: [9],
  },
  {
    key: 5,
    name_ta: "மண்டலம் 5",
    name_en: "Zone 5",
    incharge_name_ta: "பூபாலன்",
    incharge_name_en: "Bhoobalan",
    incharge_phone: null,
    ward_numbers: [10],
  },
  {
    key: 6,
    name_ta: "மண்டலம் 6",
    name_en: "Zone 6",
    incharge_name_ta: "ராஜசேகர்",
    incharge_name_en: "Rajasekar",
    incharge_phone: "8248001781",
    ward_numbers: [11],
  },
  {
    key: 7,
    name_ta: "மண்டலம் 7",
    name_en: "Zone 7",
    incharge_name_ta: "ரஞ்சித்",
    incharge_name_en: "Ranjith",
    incharge_phone: "9025508092",
    ward_numbers: [12, 13],
  },
  {
    key: 8,
    name_ta: "மண்டலம் 8",
    name_en: "Zone 8",
    incharge_name_ta: "சிவக்குமார்",
    incharge_name_en: "Sivakumar",
    incharge_phone: "8778878322",
    ward_numbers: [14],
  },
  {
    key: 9,
    name_ta: "மண்டலம் 9",
    name_en: "Zone 9",
    incharge_name_ta: "கிருஷ்ணன்",
    incharge_name_en: "Krishnan",
    incharge_phone: "9788119039",
    ward_numbers: [15],
  },
];

export interface SeedWard {
  ward_number: number;
  name_ta: string;
  name_en: string;
  secretary_name_ta: string;
  secretary_name_en: string;
  secretary_phone: string | null;
  secretary2_name_ta?: string;
  secretary2_name_en?: string;
  secretary2_phone?: string | null;
  zone_key: number | null;
}

export const seedWards: SeedWard[] = [
  {
    ward_number: 1,
    name_ta: "வார்டு 1",
    name_en: "Ward 1",
    secretary_name_ta: "சபரி",
    secretary_name_en: "Sabari",
    secretary_phone: "8637476340",
    secretary2_name_ta: "அருண்",
    secretary2_name_en: "Arun",
    secretary2_phone: "9500539900",
    zone_key: 1,
  },
  {
    ward_number: 2,
    name_ta: "வார்டு 2",
    name_en: "Ward 2",
    secretary_name_ta: "மோகன்",
    secretary_name_en: "Mohan",
    secretary_phone: "8438087548",
    zone_key: 1,
  },
  {
    ward_number: 3,
    name_ta: "வார்டு 3",
    name_en: "Ward 3",
    secretary_name_ta: "ரமேஷ்",
    secretary_name_en: "Ramesh",
    secretary_phone: "9976583617",
    zone_key: 2,
  },
  {
    ward_number: 4,
    name_ta: "வார்டு 4",
    name_en: "Ward 4",
    secretary_name_ta: "ஐஸ்வர்யா",
    secretary_name_en: "Aishwarya",
    secretary_phone: "9597427949",
    zone_key: 2,
  },
  {
    ward_number: 5,
    name_ta: "வார்டு 5",
    name_en: "Ward 5",
    secretary_name_ta: "சையத்பாட்ஷா",
    secretary_name_en: "Syed Basha",
    secretary_phone: null,
    zone_key: null,
  },
  {
    ward_number: 6,
    name_ta: "வார்டு 6",
    name_en: "Ward 6",
    secretary_name_ta: "முருகேசன்",
    secretary_name_en: "Murugesan",
    secretary_phone: "9655015268",
    zone_key: null,
  },
  {
    ward_number: 7,
    name_ta: "வார்டு 7",
    name_en: "Ward 7",
    secretary_name_ta: "திவாகர்",
    secretary_name_en: "Divagar",
    secretary_phone: "6382638372",
    zone_key: 3,
  },
  {
    ward_number: 8,
    name_ta: "வார்டு 8",
    name_en: "Ward 8",
    secretary_name_ta: "விக்னேஷ்",
    secretary_name_en: "Vignesh",
    secretary_phone: "9500899740",
    secretary2_name_ta: "ராம்குமார்",
    secretary2_name_en: "Ramkumar",
    secretary2_phone: "7397067547",
    zone_key: 3,
  },
  {
    ward_number: 9,
    name_ta: "வார்டு 9",
    name_en: "Ward 9",
    secretary_name_ta: "அருண்குமார்",
    secretary_name_en: "Arunkumar",
    secretary_phone: "9003637694",
    zone_key: 4,
  },
  {
    ward_number: 10,
    name_ta: "வார்டு 10",
    name_en: "Ward 10",
    secretary_name_ta: "கோபிநாத்",
    secretary_name_en: "Gopinath",
    secretary_phone: "8667049257",
    zone_key: 5,
  },
  {
    ward_number: 11,
    name_ta: "வார்டு 11",
    name_en: "Ward 11",
    secretary_name_ta: "தங்கராஜ்",
    secretary_name_en: "Thangaraj",
    secretary_phone: "7695938308",
    zone_key: 6,
  },
  {
    ward_number: 12,
    name_ta: "வார்டு 12",
    name_en: "Ward 12",
    secretary_name_ta: "பிரேம்நாத்",
    secretary_name_en: "Premnath",
    secretary_phone: "7806863205",
    zone_key: 7,
  },
  {
    ward_number: 13,
    name_ta: "வார்டு 13",
    name_en: "Ward 13",
    secretary_name_ta: "பிரதீப்",
    secretary_name_en: "Pradeep",
    secretary_phone: "9080429296",
    zone_key: 7,
  },
  {
    ward_number: 14,
    name_ta: "வார்டு 14",
    name_en: "Ward 14",
    secretary_name_ta: "அருண்பிரசந்த்",
    secretary_name_en: "Arunprasanth",
    secretary_phone: "8072737583",
    secretary2_name_ta: "ரஞ்சித்",
    secretary2_name_en: "Ranjith",
    secretary2_phone: "9025239120",
    zone_key: 8,
  },
  {
    ward_number: 15,
    name_ta: "வார்டு 15",
    name_en: "Ward 15",
    secretary_name_ta: "மோகன்ராஜ்",
    secretary_name_en: "Mohanraj",
    secretary_phone: "8220810481",
    zone_key: 9,
  },
];

export type SeedStaffRole = "ward_admin" | "zonal_admin" | "super_admin";

export interface SeedStaff {
  key: string;
  email: string;
  password: string;
  name_ta: string;
  name_en: string;
  role: SeedStaffRole;
  ward_number: number | null;
  zone_key: number | null;
}

export const wardEmail = (wardNumber: number) =>
  `ward${wardNumber}@${APP.emailDomain}`;

export const zoneEmail = (zoneKey: number) =>
  `zone${zoneKey}@${APP.emailDomain}`;

export const seedStaff: SeedStaff[] = [
  {
    key: "super",
    email: "tvkariyappampalayamperur27@gmail.com",
    password: "Admin@2026",
    name_ta: "மாவட்ட நிர்வாகம்",
    name_en: "District Administrator",
    role: "super_admin",
    ward_number: null,
    zone_key: null,
  },
  ...seedWards.map((ward) => ({
    key: `ward-${ward.ward_number}`,
    email: wardEmail(ward.ward_number),
    password: `Ward${ward.ward_number}@2026`,
    name_ta: ward.secretary_name_ta,
    name_en: ward.secretary_name_en,
    role: "ward_admin" as const,
    ward_number: ward.ward_number,
    zone_key: ward.zone_key,
  })),
  ...seedZones.map((zone) => ({
    key: `zone-${zone.key}`,
    email: zoneEmail(zone.key),
    password: `Zone${zone.key}@2026`,
    name_ta: zone.incharge_name_ta,
    name_en: zone.incharge_name_en,
    role: "zonal_admin" as const,
    ward_number: null,
    zone_key: zone.key,
  })),
];

export const getSeedZoneForWard = (wardNumber: number) =>
  seedZones.find((zone) => zone.ward_numbers.includes(wardNumber)) ?? null;

export const seedZoneId = (zoneKey: number) =>
  `11111111-1111-4111-8111-${String(zoneKey).padStart(12, "0")}`;

export const seedWardId = (wardNumber: number) =>
  `22222222-2222-4222-8222-${String(wardNumber).padStart(12, "0")}`;

export function getSeedWardOptions(locale: "ta" | "en") {
  return [...seedWards]
    .sort((a, b) => a.ward_number - b.ward_number)
    .map((ward) => ({
      id: seedWardId(ward.ward_number),
      ward_number: ward.ward_number,
      name: locale === "ta" ? ward.name_ta : ward.name_en,
      zone_id: ward.zone_key != null ? seedZoneId(ward.zone_key) : null,
      incharge_name:
        locale === "ta" ? ward.secretary_name_ta : ward.secretary_name_en,
      incharge_phone: ward.secretary_phone,
      secretary2_name:
        locale === "ta"
          ? (ward.secretary2_name_ta ?? null)
          : (ward.secretary2_name_en ?? null),
      secretary2_phone: ward.secretary2_phone ?? null,
    }));
}
