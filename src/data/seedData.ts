import type { FoodDonation, FoodImageKey, MedicalRequest } from '../types';

export const HERO_IMAGE = '/src/assets/images/hero_foodshare_1797867194422.jpg';

export const FOOD_IMAGE_MAP: Record<FoodImageKey, string> = {
  cooked_meals: '/src/assets/images/food_cooked_meals_1797867195987.jpg',
  grains_produce: '/src/assets/images/food_grains_produce_1797867196598.jpg',
  bakery_items: '/src/assets/images/food_bakery_items_1797867198938.jpg',
  generic: '/src/assets/images/food_cooked_meals_1797867195987.jpg',
};

// Empty for fresh production publish — all listings and requests come from live Firestore data.
export const SAMPLE_FOOD_DONATIONS: FoodDonation[] = [];

export const SAMPLE_MEDICAL_REQUESTS: MedicalRequest[] = [];

export const FOOD_CATEGORY_IMAGE_KEY = (category: string): FoodImageKey => {
  if (category === 'Cooked Meals') return 'cooked_meals';
  if (category === 'Rice and Grains' || category === 'Fruits' || category === 'Vegetables') {
    return 'grains_produce';
  }
  if (category === 'Bakery Items') return 'bakery_items';
  return 'generic';
};
