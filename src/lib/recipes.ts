import { words } from './categories';
import { bucketOf, daysUntil } from './dates';
import type { Ingredient, Lot, Product, Recipe } from './types';

const r = (id: string, name: string, minutes: number, ings: string, steps: string): Recipe => ({
  id: 'r-' + id, createdAt: 0, updatedAt: 0, custom: false, name, minutes,
  ingredients: ings.split(',').map(s => s.trim()).map(s => s.endsWith('?') ? { name: s.slice(0, -1), optional: true } : { name: s }),
  steps: steps.split('|').map(s => s.trim())
});
export const BUILT_IN: Recipe[] = [
  r('omelet', 'Veggie omelet', 10, 'eggs, cheese, spinach?, onion?, butter?', 'Whisk 2–3 eggs with a pinch of salt.|Soften the vegetables in a little butter.|Pour in the eggs, add cheese when nearly set, then fold.'),
  r('tacos', 'Weeknight tacos', 20, 'ground beef, tortillas, cheese, lettuce?, salsa?, onion?', 'Brown the beef until no pink remains (160°F / 71°C).|Season with salt and any taco spices you have.|Fill warm tortillas and add toppings.'),
  r('pasta', 'Tomato garlic pasta', 20, 'pasta, tomato, garlic, parmesan?, basil?', 'Boil the pasta and save a cup of the water.|Sizzle garlic in oil, add tomatoes and simmer.|Toss with the pasta and a splash of the water.'),
  r('friedrice', 'Clear-the-fridge fried rice', 15, 'rice, eggs, carrot?, peas?, onion?, soy sauce', 'Scramble the eggs and set aside.|Stir-fry the vegetables, then add cold cooked rice.|Return the eggs and season with soy sauce.'),
  r('stirfry', 'Chicken stir-fry', 25, 'chicken, broccoli, bell pepper?, garlic, soy sauce, rice', 'Start the rice.|Cook sliced chicken through (165°F / 74°C), then set aside.|Stir-fry the vegetables, return the chicken and add soy sauce.'),
  r('sheetchicken', 'Sheet-pan chicken and potatoes', 45, 'chicken, potatoes, carrot?, onion?, lemon?', 'Heat the oven to 425°F / 220°C.|Toss everything with oil, salt and pepper.|Roast until the chicken reaches 165°F / 74°C.'),
  r('quesadilla', 'Crispy quesadillas', 10, 'tortillas, cheese, chicken?, beans?, salsa?', 'Fill half of a tortilla with cheese and extras.|Fold and toast in a dry pan until crisp on both sides.'),
  r('grilledcheese', 'Grilled cheese and tomato soup', 15, 'bread, cheese, butter, tomato soup', 'Warm the soup.|Butter the bread, add cheese and toast slowly on both sides.'),
  r('chili', 'One-pot bean chili', 40, 'beans, tomato, onion, garlic?, ground beef?, cheese?', 'Soften the onion and garlic, and brown the beef if using.|Add beans, tomatoes and chili spices.|Simmer for 25 minutes.'),
  r('smoothie', 'Berry banana smoothie', 5, 'banana, berries, milk, yogurt?', 'Blend everything until smooth.'),
  r('pancakes', 'Weekend pancakes', 20, 'flour, milk, eggs, butter?, syrup?', 'Whisk 1 cup each of flour and milk with 1 egg and 2 tsp baking powder.|Cook on a medium pan and flip when bubbles pop.'),
  r('frenchtoast', 'French toast', 15, 'bread, eggs, milk, syrup?', 'Whisk eggs with a splash of milk.|Soak the bread briefly and fry until golden on both sides.'),
  r('salmon', 'Lemon salmon and greens', 20, 'salmon, lemon, spinach, garlic?', 'Heat the oven to 400°F / 200°C.|Season the salmon, top with lemon and bake for 12–15 minutes (145°F / 63°C).|Wilt the greens with garlic.'),
  r('soup', 'Use-it-up vegetable soup', 35, 'onion, carrot, broth, potatoes?, celery?, beans?', 'Soften the onion, carrot and celery in oil.|Add broth and the other vegetables.|Simmer until tender, about 20 minutes.'),
  r('burrito', 'Rice and bean bowls', 20, 'rice, beans, salsa, avocado?, cheese?, corn?', 'Cook the rice and warm the beans.|Layer into bowls and add your toppings.'),
  r('tunamelt', 'Tuna melts', 12, 'tuna, bread, cheese, mayonnaise, celery?', 'Mix the tuna with mayonnaise.|Pile on bread, top with cheese and broil until bubbling.'),
  r('alfredo', 'Creamy chicken pasta', 30, 'pasta, chicken, cream, parmesan, garlic?', 'Cook the pasta.|Cook the chicken through (165°F / 74°C) and set aside.|Simmer cream with garlic and parmesan, then toss it all together.'),
  r('meatballs', 'Spaghetti with meat sauce', 35, 'pasta, ground beef, pasta sauce, onion?, parmesan?', 'Brown the beef and onion until no pink remains (160°F / 71°C).|Add the sauce and simmer for 15 minutes.|Serve over pasta.'),
  r('parfait', 'Yogurt parfait', 5, 'yogurt, berries, granola, honey?', 'Layer yogurt, fruit and granola in a glass.'),
  r('oatmeal', 'Banana oatmeal', 8, 'oats, milk, banana, honey?, peanut butter?', 'Simmer the oats in milk for 5 minutes.|Top with sliced banana.'),
  r('salad', 'Big chopped salad', 15, 'lettuce, tomato, cucumber, cheese?, chicken?, dressing', 'Chop everything small.|Toss with dressing just before eating.'),
  r('mac', 'Stovetop mac and cheese', 20, 'pasta, cheese, milk, butter', 'Cook the pasta and drain.|Stir in butter, milk and cheese over low heat until creamy.'),
  r('bananabread', 'Ripe banana bread', 65, 'banana, flour, sugar, eggs, butter', 'Heat the oven to 350°F / 175°C.|Mash 3 bananas with melted butter, sugar and 1 egg, then fold in 1½ cups flour and 1 tsp baking soda.|Bake for 55–60 minutes.'),
  r('turkeywrap', 'Turkey avocado wraps', 10, 'tortillas, turkey, avocado, lettuce?, cheese?', 'Mash the avocado onto the tortillas.|Layer on the turkey and greens, then roll.'),
  r('curry', 'Coconut chickpea curry', 30, 'chickpeas, coconut milk, onion, tomato, garlic?, rice, spinach?', 'Start the rice.|Soften the onion and garlic with curry spices.|Add tomatoes, chickpeas and coconut milk, then simmer for 15 minutes.'),
  r('breakfasthash', 'Bacon and potato hash', 30, 'potatoes, bacon, eggs, onion?', 'Crisp the bacon, then fry diced potatoes in the same pan until golden.|Top with fried eggs.'),
  r('shrimp', 'Garlic butter shrimp', 15, 'shrimp, garlic, butter, lemon?, pasta?', 'Melt butter with garlic.|Cook the shrimp for 2 minutes a side until opaque, then finish with lemon.'),
  r('pbj', 'Peanut butter banana toast', 5, 'bread, peanut butter, banana, honey?', 'Toast the bread, spread and top with banana.')
];
const KINDS: Record<string, string> = {
  pasta: 'spaghetti penne macaroni linguine fusilli rotini fettuccine rigatoni farfalle ziti', cheese: 'cheddar mozzarella parmesan colby gouda swiss provolone',
  berry: 'strawberry blueberry raspberry blackberry', bean: 'pinto kidney cannellini garbanzo', broth: 'stock bouillon', oat: 'oatmeal', lettuce: 'romaine iceberg',
  chickpea: 'garbanzo', yogurt: 'yoghurt', tortilla: 'wrap', bread: 'sourdough baguette', beef: 'hamburger', mayonnaise: 'mayo', spinach: 'kale', 'pasta sauce': 'marinara', tomato: 'passata', granola: 'muesli'
};
// "Chicken" should not be satisfied by chicken broth, nor "butter" by peanut butter.
const CHANGERS = new Set('broth stock soup chip cracker cookie candy chocolate sauce juice powder noodle bar ramen cereal cake peanut almond coconut flavor flavored seasoning vinegar spray coffee tea pizza dressing jam jelly ketchup paste filling nugget salad cream creamer pepper pie corn bread'.split(' '));
const NOT_FOOD = new Set(['Baby', 'Cleaning', 'Household', 'Personal Care', 'Pet']);
export function matches(ing: string, p: Pick<Product, 'name' | 'category'>) {
  if (NOT_FOOD.has(p.category)) return false;
  const want = words(ing), have = words(p.name), key = want.join(' ');
  const alts = (KINDS[key] ?? '').split(' ').filter(Boolean);
  const direct = want.length > 0 && want.every(w => have.includes(w)), viaKind = alts.some(a => have.includes(a));
  if (!direct && !viaKind) return false;
  return !have.some(w => CHANGERS.has(w) && !want.includes(w) && !alts.includes(w));
}
export interface Idea { recipe: Recipe; have: { ing: Ingredient; product: Product; days: number | null }[]; missing: Ingredient[]; score: number; soon: Product[] }
/** Ranks meals by how complete they are and how many soon-due items they use. */
export function suggest(recipes: Recipe[], products: Product[], lots: Lot[]): Idea[] {
  const stock = new Map<string, Lot[]>();
  // Anything past a printed use-by date is never suggested for cooking.
  for (const l of lots) if (!(l.expKind === 'use-by' && l.expDate && bucketOf(l.expDate) === 'past')) stock.set(l.productId, [...(stock.get(l.productId) ?? []), l]);
  const avail = products.filter(p => stock.has(p.id)).map(p => {
    const ds = stock.get(p.id)!.filter(l => l.expDate).map(l => daysUntil(l.expDate));
    return { p, days: ds.length ? Math.min(...ds) : null };
  }).sort((a, b) => (a.days ?? 999) - (b.days ?? 999));
  return recipes.map(recipe => {
    const have: Idea['have'] = [], missing: Ingredient[] = [], soon: Product[] = [];
    for (const ing of recipe.ingredients) {
      const hit = avail.find(a => matches(ing.name, a.p));
      if (hit) { have.push({ ing, product: hit.p, days: hit.days }); if (hit.days !== null && hit.days <= 7 && !soon.includes(hit.p)) soon.push(hit.p); } else missing.push(ing);
    }
    const core = recipe.ingredients.filter(i => !i.optional), got = have.filter(h => !h.ing.optional).length;
    const urgency = soon.reduce((s, p) => s + (8 - Math.max(0, avail.find(a => a.p === p)!.days!)) / 8, 0);
    return { recipe, have, missing, soon, score: got / Math.max(1, core.length) * 3 + urgency * 1.2 + (have.length - got) * 0.1 };
  }).sort((a, b) => b.score - a.score);
}
