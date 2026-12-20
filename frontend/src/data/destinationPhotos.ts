type Photo = {
  src: string;
  description: string; // read aloud to visitors who cannot see the photo
};

// The database has no photos yet, so they are matched here by destination slug.
// For a new destination, add its photo to public/images and one entry below.
const destinationPhotos = new Map<string, Photo>([
  [
    "pokhara",
    {
      src: "/images/pokhara.jpg",
      description: "Machapuchare peak above the green hills beside Phewa Lake",
    },
  ],
  [
    "chitwan",
    {
      src: "/images/chitwan.jpg",
      description: "One-horned rhinoceros with her calf in the grass",
    },
  ],
  [
    "lumbini",
    {
      src: "/images/lumbini.jpg",
      description: "White Maya Devi Temple reflected in the sacred pond",
    },
  ],
  [
    "mustang",
    {
      src: "/images/mustang.jpg",
      description: "Stone houses of Kagbeni village below snowy mountains",
    },
  ],
  [
    "ilam",
    {
      src: "/images/ilam.jpg",
      description: "Visitors walking along a ridge of tea bushes in Kanyam",
    },
  ],
]);

const defaultPhoto: Photo = { src: "/images/hero-annapurna.jpg", description: "" };

export function getDestinationPhoto(destinationSlug: string): Photo {
  return destinationPhotos.get(destinationSlug) ?? defaultPhoto;
}
