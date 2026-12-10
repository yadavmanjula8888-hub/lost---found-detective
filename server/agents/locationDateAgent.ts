import type { ItemRecord } from '../../shared/types.ts';

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function compareLocationAndDate(
  lostItem: ItemRecord,
  foundItem: ItemRecord
): {
  locationScore: number;
  dateScore: number;
  locationComparison: string;
  dateComparison: string;
} {
  const norm = (v: string) => v.trim().toLowerCase();

  let locationScore = 0;
  let locationComparison = '';

  const sameCountry = norm(lostItem.country) === norm(foundItem.country);
  const sameState =
    Boolean(lostItem.state && foundItem.state) &&
    norm(lostItem.state) === norm(foundItem.state);
  const sameCity = norm(lostItem.city) === norm(foundItem.city);

  if (
    typeof lostItem.lat === 'number' &&
    typeof lostItem.lng === 'number' &&
    typeof foundItem.lat === 'number' &&
    typeof foundItem.lng === 'number'
  ) {
    const km = haversineKm(lostItem.lat, lostItem.lng, foundItem.lat, foundItem.lng);
    if (km <= 1) locationScore = 98;
    else if (km <= 5) locationScore = 88;
    else if (km <= 20) locationScore = 72;
    else if (km <= 60) locationScore = 48;
    else locationScore = sameCountry ? 20 : 5;

    locationComparison = `Approximate distance is ${km.toFixed(2)} km (${lostItem.city}, ${lostItem.country} vs ${foundItem.city}, ${foundItem.country}).`;
  } else if (sameCountry && sameCity) {
    const locA = norm(lostItem.location);
    const locB = norm(foundItem.location);
    const wordsA = locA.split(/\W+/).filter((w) => w.length > 2);
    const sharedVenue = wordsA.some((w) => locB.includes(w));
    locationScore = sharedVenue ? 94 : 80;
    locationComparison = sharedVenue
      ? `Both reports are in ${lostItem.city}, ${lostItem.country} and reference overlapping venue details.`
      : `Both reports are in ${lostItem.city}, ${lostItem.country}.`;
  } else if (sameCountry && sameState) {
    locationScore = 45;
    locationComparison = `Same state/region (${lostItem.state}, ${lostItem.country}) but different cities (${lostItem.city} vs ${foundItem.city}).`;
  } else if (sameCountry) {
    locationScore = 20;
    locationComparison = `Same country (${lostItem.country}) but different cities (${lostItem.city} vs ${foundItem.city}).`;
  } else {
    locationScore = 5;
    locationComparison = `Different countries (${lostItem.country} vs ${foundItem.country}).`;
  }

  // Date comparison: found date should normally be on or after lost date
  const lostTime = new Date(lostItem.date).getTime();
  const foundTime = new Date(foundItem.date).getTime();
  const signedDays = (foundTime - lostTime) / (1000 * 60 * 60 * 24);

  let dateScore = 0;
  let dateComparison = '';

  if (Number.isNaN(signedDays)) {
    dateScore = 40;
    dateComparison = 'One or more report dates could not be parsed precisely.';
  } else if (signedDays === 0) {
    dateScore = 100;
    dateComparison = `Reported lost and found on the exact same date (${lostItem.date}).`;
  } else if (signedDays > 0 && signedDays <= 2) {
    dateScore = 92;
    dateComparison = `Found ${Math.round(signedDays)} day(s) after the reported lost date.`;
  } else if (signedDays > 2 && signedDays <= 7) {
    dateScore = 78;
    dateComparison = `Found ${Math.round(signedDays)} days after the reported lost date.`;
  } else if (signedDays > 7 && signedDays <= 30) {
    dateScore = 55;
    dateComparison = `Found ${Math.round(signedDays)} days after the reported lost date.`;
  } else if (signedDays < 0 && signedDays >= -2) {
    // Allow small timezone or memory +/- 2 days discrepancy
    dateScore = 65;
    dateComparison = `Found date (${foundItem.date}) is within 2 days prior to reported lost date (${lostItem.date}), possibly due to date estimation.`;
  } else if (signedDays < -2) {
    dateScore = 10;
    dateComparison = `Found date (${foundItem.date}) precedes reported lost date (${lostItem.date}) by ${Math.abs(Math.round(signedDays))} days.`;
  } else {
    dateScore = 25;
    dateComparison = `${Math.round(signedDays)} days elapsed between lost and found reports.`;
  }

  return {
    locationScore,
    dateScore,
    locationComparison,
    dateComparison,
  };
}
