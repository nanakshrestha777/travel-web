export type PhotoCredit = {
  subject: string;
  photographer: string;
  photoUrl: string;
  licenceName: string;
  licenceUrl: string;
};

const commonsUrl = "https://commons.wikimedia.org/wiki/File:";
const licencesUrl = "https://creativecommons.org/licenses";

// The photo licences require these credits. Keep them while the photos are used.
export const photoCredits: PhotoCredit[] = [
  {
    subject: "Annapurna range",
    photographer: "Bijay Chaurasia",
    photoUrl: `${commonsUrl}View_of_Annapurna_South_and_Machapuchare_from_Sarangkot,_Nepal-WLV-1659.jpg`,
    licenceName: "CC BY-SA 4.0",
    licenceUrl: `${licencesUrl}/by-sa/4.0/`,
  },
  {
    subject: "Pokhara",
    photographer: "Jean-Marie Hullot",
    photoUrl: `${commonsUrl}Phewa_lake_in_Pokhara_(16093216252).jpg`,
    licenceName: "CC BY 2.0",
    licenceUrl: `${licencesUrl}/by/2.0/`,
  },
  {
    subject: "Chitwan",
    photographer: "Aditya Pal",
    photoUrl: `${commonsUrl}Greater_one-horned_rhinoceros_at_Chitwan.jpg`,
    licenceName: "CC BY-SA 4.0",
    licenceUrl: `${licencesUrl}/by-sa/4.0/`,
  },
  {
    subject: "Lumbini",
    photographer: "Rangan Datta Wiki",
    photoUrl: `${commonsUrl}Lumbini_Maya_Devi_Temple_1.jpg`,
    licenceName: "CC BY-SA 4.0",
    licenceUrl: `${licencesUrl}/by-sa/4.0/`,
  },
  {
    subject: "Mustang",
    photographer: "Bijay Chaurasia",
    photoUrl: `${commonsUrl}Kagbeni_Mustang-WLV-0741.jpg`,
    licenceName: "CC BY-SA 4.0",
    licenceUrl: `${licencesUrl}/by-sa/4.0/`,
  },
  {
    subject: "Ilam",
    photographer: "Kankai Desk",
    photoUrl: `${commonsUrl}Kanyam_tea_garden_Nepal.jpg`,
    licenceName: "CC BY 4.0",
    licenceUrl: `${licencesUrl}/by/4.0/`,
  },
];
