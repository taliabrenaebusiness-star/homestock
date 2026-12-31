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
  r('pbj', 'Peanut butter banana toast', 5, 'bread, peanut butter, banana, honey?', 'Toast the bread, spread and top with banana.'),
  r('turkeychili', 'Turkey and corn chili', 40, 'ground turkey, beans, tomato, corn?, onion?, bell pepper?', 'Brown the turkey and onion until it reaches 165°F / 74°C.|Add beans, tomatoes, corn and chili spices.|Simmer for 25 minutes.'),
  r('stuffedpeppers', 'Stuffed bell peppers', 50, 'bell pepper, ground beef, rice, tomato?, cheese?', 'Heat the oven to 375°F / 190°C and cook the rice.|Brown the beef until no pink remains (160°F / 71°C), then mix with the rice and tomatoes.|Fill halved peppers, cover and bake for 30 minutes. Add cheese for the last 5.'),
  r('burgers', 'Homemade burgers', 20, 'ground beef, buns, cheese?, lettuce?, tomato?, onion?', 'Shape the beef into patties and season just before cooking.|Cook until the centers reach 160°F / 71°C.|Melt cheese on top and build on toasted buns.'),
  r('sloppyjoes', 'Sloppy joes', 25, 'ground beef, buns, ketchup, onion?, bell pepper?', 'Brown the beef with the onion and pepper until no pink remains (160°F / 71°C).|Stir in ketchup and a little mustard or vinegar, then simmer for 10 minutes.|Spoon onto toasted buns.'),
  r('shepherdspie', 'Shepherd’s pie', 55, 'ground beef, potatoes, carrot?, peas?, onion?, milk?, butter?', 'Boil the potatoes, then mash with milk and butter.|Brown the beef with the vegetables (160°F / 71°C) and add a splash of broth or water.|Top with the mash and bake at 400°F / 200°C for 20 minutes.'),
  r('beefbroccoli', 'Beef and broccoli', 25, 'beef, broccoli, soy sauce, rice, garlic?', 'Start the rice.|Sear thinly sliced beef in a hot pan, then set aside.|Steam-fry the broccoli with garlic and a splash of water, return the beef and add soy sauce.'),
  r('steakpotatoes', 'Steak and roasted potatoes', 40, 'steak, potatoes, butter?, garlic?, broccoli?', 'Roast cut potatoes at 425°F / 220°C for 30 minutes.|Sear the steak to at least 145°F / 63°C.|Rest for 3 minutes, then finish with garlic butter.'),
  r('meatloaf', 'Classic meatloaf', 70, 'ground beef, eggs, bread, ketchup, onion?, milk?', 'Heat the oven to 350°F / 175°C.|Mix the beef with 1 egg, torn bread, chopped onion and a splash of milk.|Shape, spread with ketchup and bake for about 1 hour, to 160°F / 71°C.'),
  r('fajitas', 'Sheet-pan chicken fajitas', 30, 'chicken, bell pepper, onion, tortillas, salsa?, avocado?, sour cream?', 'Heat the oven to 425°F / 220°C.|Toss sliced chicken, peppers and onion with oil and taco spices.|Roast for about 20 minutes, until the chicken reaches 165°F / 74°C, then fill tortillas.'),
  r('chickensoup', 'Chicken noodle soup', 40, 'chicken, broth, carrot, noodles, celery?, onion?', 'Soften the vegetables in a little oil.|Add broth and chicken, simmer until it reaches 165°F / 74°C, then shred.|Cook the noodles in the soup.'),
  r('bbqchicken', 'BBQ chicken sandwiches', 30, 'chicken, bbq sauce, buns, onion?, cheese?', 'Simmer the chicken in a little water until it reaches 165°F / 74°C.|Shred, stir in the sauce and warm through.|Pile onto buns.'),
  r('parmchicken', 'Easy chicken parmesan', 40, 'chicken, pasta sauce, mozzarella, pasta?, parmesan?', 'Heat the oven to 400°F / 200°C.|Season the chicken, cover with sauce and bake for 20 minutes.|Add cheese and bake until the chicken reaches 165°F / 74°C.'),
  r('lemonchicken', 'Lemon garlic chicken and rice', 35, 'chicken, lemon, garlic, rice, broth?', 'Brown the chicken and garlic.|Add rice, lemon juice and twice as much broth or water as rice.|Cover and simmer for 18 to 20 minutes, until the chicken reaches 165°F / 74°C.'),
  r('chickencaesar', 'Chicken Caesar wraps', 15, 'chicken, tortillas, lettuce, dressing, parmesan?', 'Use cooked chicken, or cook it through (165°F / 74°C) and slice.|Toss lettuce with dressing and parmesan.|Roll everything in tortillas.'),
  r('enchiladas', 'Cheesy chicken enchiladas', 45, 'chicken, tortillas, cheese, enchilada sauce, beans?, onion?', 'Heat the oven to 375°F / 190°C.|Roll cooked chicken and cheese in tortillas and line up in a dish.|Cover with sauce and cheese, then bake for 20 minutes.'),
  r('chickensalad', 'Chicken salad sandwiches', 10, 'chicken, mayonnaise, bread, celery?, grapes?', 'Chop cooked, chilled chicken.|Mix with mayonnaise, celery and grapes.|Pile onto bread.'),
  r('turkeyburgers', 'Turkey burgers', 20, 'ground turkey, buns, lettuce?, tomato?, avocado?', 'Season the turkey and shape into patties.|Cook until the centers reach 165°F / 74°C.|Build on toasted buns.'),
  r('porkchops', 'Pork chops and apples', 30, 'pork, apple, onion?, butter?', 'Sear the pork chops, then set aside.|Soften sliced apples and onion in butter.|Return the pork and cook to 145°F / 63°C. Rest for 3 minutes.'),
  r('sausagepeppers', 'Sausage and peppers', 30, 'sausage, bell pepper, onion, buns?, pasta?', 'Brown the sausage, then slice.|Soften the peppers and onion in the same pan.|Return the sausage and cook to 160°F / 71°C (165°F / 74°C for poultry sausage).'),
  r('sausagepasta', 'Creamy sausage pasta', 25, 'sausage, pasta, cream, spinach?, garlic?, parmesan?', 'Cook the pasta.|Crumble and brown the sausage until cooked through (160°F / 71°C, or 165°F / 74°C for poultry).|Add cream, garlic and spinach, then toss with the pasta.'),
  r('hamsliders', 'Ham and cheese sliders', 20, 'ham, cheese, rolls, butter?, mustard?', 'Heat the oven to 350°F / 175°C.|Fill split rolls with ham and cheese and brush with butter.|Cover and bake for 15 minutes.'),
  r('carbonara', 'Bacon and egg pasta', 20, 'pasta, bacon, eggs, parmesan', 'Crisp the bacon and cook the pasta, saving some of the water.|Off the heat, toss the hot pasta with beaten eggs and parmesan.|Loosen with pasta water until silky. Pasteurized eggs are the safest choice.'),
  r('blt', 'BLT sandwiches', 15, 'bacon, bread, lettuce, tomato, mayonnaise?', 'Crisp the bacon and toast the bread.|Layer with lettuce, tomato and mayonnaise.'),
  r('fishtacos', 'Fish tacos', 20, 'fish, tortillas, cabbage?, lime?, avocado?, salsa?', 'Season the fish and cook until it flakes easily (145°F / 63°C).|Break into warm tortillas.|Top with cabbage, avocado and lime.'),
  r('shrimpstirfry', 'Shrimp fried rice', 20, 'shrimp, rice, eggs, peas?, carrot?, soy sauce', 'Cook the shrimp until opaque, then set aside.|Scramble the eggs, then stir-fry cold cooked rice and vegetables.|Return the shrimp and add soy sauce.'),
  r('tunapasta', 'Tuna pasta bake', 35, 'tuna, pasta, cheese, milk, peas?, corn?', 'Cook the pasta and heat the oven to 400°F / 200°C.|Melt most of the cheese into warm milk, then stir in the pasta, tuna and vegetables.|Top with the rest of the cheese and bake for 15 minutes.'),
  r('salmonbowl', 'Salmon rice bowls', 25, 'salmon, rice, cucumber?, avocado?, soy sauce?, carrot?', 'Start the rice.|Roast the salmon at 400°F / 200°C for 12 to 15 minutes (145°F / 63°C).|Flake over rice with the vegetables and soy sauce.'),
  r('pizza', 'Tortilla pizzas', 12, 'tortillas, cheese, pasta sauce, pepperoni?, mushrooms?, bell pepper?', 'Heat the oven to 425°F / 220°C.|Spread sauce on tortillas and add cheese and toppings.|Bake for 6 to 8 minutes, until crisp.'),
  r('ravioli', 'Ravioli with garlic spinach', 15, 'ravioli, spinach, garlic?, butter?, parmesan?', 'Boil the ravioli as the package says.|Wilt the spinach with garlic and butter.|Toss together and top with parmesan.'),
  r('pesto', 'Pesto pasta with tomatoes', 15, 'pasta, pesto, tomato?, chicken?, parmesan?', 'Boil the pasta and save a little water.|Toss with pesto, chopped tomatoes and a splash of the water.'),
  r('veggiestirfry', 'Rainbow veggie stir-fry', 20, 'broccoli, carrot, bell pepper, soy sauce, rice?, mushrooms?', 'Start the rice.|Stir-fry the firmest vegetables first, then the softer ones.|Season with soy sauce.'),
  r('loadedpotatoes', 'Loaded baked potatoes', 60, 'potatoes, cheese, butter?, sour cream?, bacon?, broccoli?', 'Prick the potatoes and bake at 400°F / 200°C for 50 to 60 minutes, or microwave until soft.|Split and fill with your toppings.'),
  r('sweetpotatotacos', 'Sweet potato and black bean tacos', 35, 'sweet potato, black beans, tortillas, avocado?, cheese?, lime?', 'Roast diced sweet potatoes at 425°F / 220°C for 25 minutes.|Warm the beans with taco spices.|Fill tortillas and add toppings.'),
  r('lentilsoup', 'Cozy lentil soup', 45, 'lentils, carrot, onion, broth, celery?, tomato?', 'Soften the onion, carrot and celery.|Add lentils, broth and tomatoes.|Simmer until tender, about 30 minutes.'),
  r('potatosoup', 'Creamy potato soup', 35, 'potatoes, onion, broth, milk, cheese?, bacon?', 'Simmer diced potatoes and onion in broth until soft.|Mash some of the potatoes in the pot.|Stir in milk and cheese, and heat gently.'),
  r('mushroompasta', 'Spinach and mushroom pasta', 20, 'pasta, mushrooms, spinach, garlic?, cream?, parmesan?', 'Cook the pasta.|Brown the mushrooms, then add garlic and spinach.|Toss with the pasta and a splash of cream or pasta water.'),
  r('caprese', 'Caprese sandwiches', 10, 'bread, mozzarella, tomato, basil?, pesto?', 'Layer mozzarella, tomato and basil on bread.|Drizzle with oil and toast if you like.'),
  r('greeksalad', 'Greek chickpea salad', 15, 'chickpeas, cucumber, tomato, feta?, olives?, onion?', 'Rinse the chickpeas and chop the vegetables.|Toss with oil, lemon or vinegar, and feta.'),
  r('breakfastburrito', 'Breakfast burritos', 15, 'eggs, tortillas, cheese, sausage?, bacon?, potatoes?, salsa?', 'Cook any sausage or bacon through.|Scramble the eggs until set.|Roll in warm tortillas with cheese and salsa.'),
  r('eggmuffins', 'Make-ahead egg muffins', 30, 'eggs, cheese, spinach?, bell pepper?, ham?', 'Heat the oven to 350°F / 175°C and grease a muffin tin.|Whisk the eggs with cheese and chopped extras.|Bake for 20 minutes, until set (160°F / 71°C). Refrigerate leftovers.'),
  r('avocadotoast', 'Avocado toast with egg', 8, 'bread, avocado, eggs?, lemon?', 'Toast the bread and mash the avocado on top.|Add a cooked egg and a squeeze of lemon.'),
  r('waffles', 'Waffles and berries', 15, 'waffles, berries, syrup?, yogurt?', 'Toast the waffles.|Top with berries and syrup.'),
  r('overnightoats', 'Overnight oats', 5, 'oats, milk, yogurt?, berries?, honey?', 'Stir equal parts oats and milk with a spoon of yogurt.|Refrigerate overnight and top with fruit.'),
  r('applesnack', 'Apple peanut butter plate', 5, 'apple, peanut butter, granola?', 'Slice the apple.|Serve with peanut butter and a sprinkle of granola.'),
  r('snackboard', 'Snack board dinner', 10, 'cheese, crackers, grapes?, ham?, carrot?, cucumber?, hummus?', 'Arrange everything on a board.|Let everyone help themselves.'),
  r('turkeytacos', 'Turkey tacos', 20, 'ground turkey, tortillas, cheese, corn?, salsa?, lettuce?', 'Brown the turkey until it reaches 165°F / 74°C.|Season with salt and any taco spices you have, then stir in drained corn.|Fill warm tortillas and top with cheese.'),
  r('turkeymac', 'Turkey mac and cheese skillet', 25, 'ground turkey, mac and cheese, green beans?, corn?, cheese?', 'Brown the turkey until it reaches 165°F / 74°C.|Make the mac and cheese as the box says.|Stir in the turkey and drained vegetables, then top with extra cheese.'),
  r('hammac', 'Ham and green bean mac', 20, 'ham, mac and cheese, green beans?, parmesan?', 'Make the mac and cheese as the box says.|Warm chopped ham and drained green beans in a pan.|Stir together and finish with parmesan.'),
  r('turkeyrice', 'Cheesy turkey and rice skillet', 35, 'ground turkey, rice, cheese, corn?, green beans?', 'Brown the turkey until it reaches 165°F / 74°C.|Add 1 cup rice and 2 cups water or broth, then cover and simmer for 18 to 20 minutes.|Stir in drained vegetables and melt the cheese on top.'),
  r('turkeyroni', 'Loaded turkey Rice-A-Roni', 30, 'rice a roni, ground turkey, green beans?, corn?', 'Brown the turkey until it reaches 165°F / 74°C, then set aside.|Make the Rice-A-Roni as the box says.|Stir in the turkey and drained vegetables.'),
  r('turkeypotpie', 'Turkey biscuit pot pie', 45, 'ground turkey, biscuits, cream, green beans?, corn?, onion?', 'Heat the oven to the temperature on the biscuit bag.|Brown the turkey until it reaches 165°F / 74°C, then stir in the cream and drained vegetables and simmer until thick.|Put in a baking dish, top with biscuits and bake until they are golden and cooked through.'),
  r('biscuitsgravy', 'Biscuits and turkey gravy', 30, 'biscuits, ground turkey, cream, flour?, butter?', 'Bake the biscuits as the bag says.|Brown the turkey until it reaches 165°F / 74°C, with plenty of pepper.|Add cream and a splash of water, simmer until thick and spoon over the biscuits.'),
  r('hambiscuits', 'Ham and cheddar biscuits', 25, 'biscuits, ham, cheese, honey?', 'Bake the biscuits as the bag says.|Split and fill with ham and cheese.|Return to the oven for 2 minutes to melt.'),
  r('hamquesadilla', 'Ham and cheese quesadillas', 10, 'ham, cheese, tortillas', 'Fill tortillas with ham and cheese.|Fold and toast in a dry pan until crisp on both sides.'),
  r('cornchowder', 'Ham and corn chowder', 30, 'corn, ham, cream, potatoes?, onion?, broth?, cheese?', 'Simmer potatoes and onion in broth or water until soft, if using.|Add corn, chopped ham and cream.|Heat gently for 10 minutes and top with cheese.'),
  r('parmrice', 'Creamy parmesan rice', 25, 'rice, cream, parmesan, butter?, garlic?', 'Cook the rice.|Stir in a splash of cream and plenty of parmesan over low heat.|Season with pepper.')
];
const KINDS: Record<string, string> = {
  pasta: 'spaghetti penne macaroni linguine fusilli rotini fettuccine rigatoni farfalle ziti', cheese: 'cheddar mozzarella parmesan colby gouda swiss provolone',
  berry: 'strawberry blueberry raspberry blackberry', bean: 'pinto kidney cannellini garbanzo', broth: 'stock bouillon', oat: 'oatmeal', lettuce: 'romaine iceberg',
  chickpea: 'garbanzo', fish: 'cod tilapia halibut haddock mahi catfish pollock', noodle: 'spaghetti linguine', bun: 'brioche', roll: 'slider bun', steak: 'sirloin ribeye', 'bbq sauce': 'barbecue', pork: 'porkchop', lentil: 'dal', yogurt: 'yoghurt', tortilla: 'wrap', bread: 'sourdough baguette', beef: 'hamburger', mayonnaise: 'mayo', spinach: 'kale', 'pasta sauce': 'marinara', tomato: 'passata', granola: 'muesli'
};
// "Chicken" should not be satisfied by chicken broth, nor "butter" by peanut butter.
const CHANGERS = new Set('mac roni oatmeal ham tortilla bun sour ice crumb broth stock soup chip cracker cookie candy chocolate sauce juice powder noodle bar ramen cereal cake peanut almond coconut flavor flavored seasoning vinegar spray coffee tea pizza dressing jam jelly ketchup paste filling nugget salad cream creamer pepper pie corn bread'.split(' '));
const NOT_FOOD = new Set(['Baby', 'Cleaning', 'Household', 'Personal Care', 'Pet']);
export function matches(ing: string, p: Pick<Product, 'name' | 'category'> & { brand?: string }) {
  if (NOT_FOOD.has(p.category)) return false;
  const want = words(ing), have = words(p.name).map((w, _, a) => (w === 'macaroni' && a.includes('cheese') ? 'mac' : w)), key = want.join(' ');
  if (/rice.?a.?roni/i.test(p.brand ?? '')) have.push('rice', 'roni'); // boxes often leave the brand out of the name
  if (key === 'bean' && have.includes('green')) return false; // green beans are a vegetable here
  const alts = (KINDS[key] ?? '').split(' ').filter(Boolean);
  const direct = want.length > 0 && want.every(w => have.includes(w)), viaKind = alts.some(a => have.includes(a));
  if (!direct && !viaKind) return false;
  if (['mac cheese', 'rice roni', 'biscuit'].includes(key)) return true; // "flavored", "butter" and similar don't change these
  if (key === 'tortilla') return true; // corn tortillas, flour tortillas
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
