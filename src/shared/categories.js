// UI categories and their Overpass filters (docs/01-lead-data-overpass-nominatim.md).
export const CATEGORIES = {
  restaurants: { label: "Restaurants & cafes", filters: ['["amenity"~"^(restaurant|fast_food|cafe|bar|pub|ice_cream)$"]'] },
  beauty: { label: "Hair & beauty salons", filters: ['["shop"~"^(hairdresser|beauty|cosmetics|massage)$"]'] },
  auto: { label: "Auto shops", filters: ['["shop"~"^(car_repair|tyres|car_parts|car)$"]'] },
  dentists: { label: "Dentists", filters: ['["amenity"="dentist"]', '["healthcare"="dentist"]'] },
  doctors: { label: "Doctors & clinics", filters: ['["amenity"~"^(doctors|clinic)$"]', '["healthcare"~"^(doctor|clinic|physiotherapist|optometrist|chiropractor)$"]'] },
  pets: { label: "Vets & pet shops", filters: ['["amenity"="veterinary"]', '["shop"~"^(pet|pet_grooming)$"]'] },
  gyms: { label: "Gyms & fitness", filters: ['["leisure"="fitness_centre"]'] },
  food: { label: "Bakeries & food shops", filters: ['["shop"~"^(bakery|butcher|deli|greengrocer|confectionery)$"]'] },
  florists: { label: "Florists & gifts", filters: ['["shop"~"^(florist|gift)$"]'] },
  trades: { label: "Trades", filters: ['["craft"~"^(plumber|electrician|carpenter|painter|roofer|hvac)$"]'] },
  offices: { label: "Lawyers, accountants, real estate", filters: ['["office"~"^(lawyer|accountant|estate_agent|insurance)$"]'] },
};
