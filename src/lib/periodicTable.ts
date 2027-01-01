/**
 * Periodic Table of Mixology Elements
 *
 * This defines general ingredient CATEGORIES (not specific inventory items).
 * Think of it as "what types of ingredients exist in mixology?"
 *
 * Each element has:
 * - symbol: 2-3 letter abbreviation (like periodic table)
 * - name: Full category name
 * - group: Color coding group for visual organization
 * - atomicNumber: Display number (for visual reference only)
 */

export type ElementGroup =
  | 'agave'       // Teal - Tequila, Mezcal
  | 'grain'       // Amber - Whiskey, Bourbon, Rye
  | 'cane'        // Green - Rum, Cachaça
  | 'juniper'     // Sky Blue - Gin
  | 'grape'       // Violet - Brandy, Cognac, Pisco
  | 'neutral'     // Slate - Vodka
  | 'botanical'   // Pink - Amaro, Vermouth, Bitters
  | 'acid'        // Yellow - Citrus
  | 'sugar'       // Indigo - Syrups, Liqueurs
  | 'dairy'       // Cream - Cream, Eggs
  | 'carbonation' // Silver - Soda, Tonic
  | 'garnish'     // Mint Green - Fresh herbs, garnishes
  | 'spice';      // Red - Salt, spices, pantry

export interface PeriodicElement {
  symbol: string;
  name: string;
  group: ElementGroup;
  atomicNumber: number;
  keywords?: string[]; // For matching user inventory items
  hidden?: boolean; // If true, only renders when user has matching inventory in stock
}

export interface ElementSection {
  title: string;
  elements: PeriodicElement[];
}

/**
 * CSS variable mapping for element group colors
 */
export const GROUP_COLORS: Record<ElementGroup, string> = {
  agave: 'var(--bond-agave)',
  grain: 'var(--bond-grain)',
  cane: 'var(--bond-cane)',
  juniper: 'var(--bond-juniper)',
  grape: 'var(--bond-grape)',
  neutral: 'var(--bond-neutral)',
  botanical: 'var(--bond-botanical)',
  acid: 'var(--bond-acid)',
  sugar: 'var(--bond-sugar)',
  dairy: 'var(--bond-dairy)',
  carbonation: 'var(--bond-carbonation)',
  garnish: 'var(--bond-garnish)',
  spice: 'var(--bond-salt)',
};

/**
 * All periodic table elements organized by section
 */
export const PERIODIC_SECTIONS: ElementSection[] = [
  {
    title: 'BASE SPIRITS',
    elements: [
      // Always visible (core spirits)
      { symbol: 'Rm', name: 'Rum', group: 'cane', atomicNumber: 1, keywords: ['rum', 'white rum', 'dark rum', 'spiced rum', 'aged rum', 'overproof'] },
      { symbol: 'Ra', name: 'Rhum Agricole', group: 'cane', atomicNumber: 2, keywords: ['rhum agricole', 'agricole', 'martinique'] },
      { symbol: 'Cc', name: 'Cachaça', group: 'cane', atomicNumber: 3, keywords: ['cachaca', 'cachaça'] },
      { symbol: 'Vd', name: 'Vodka', group: 'neutral', atomicNumber: 4, keywords: ['vodka'] },
      { symbol: 'Gn', name: 'Gin', group: 'juniper', atomicNumber: 5, keywords: ['gin', 'london dry', 'old tom', 'navy strength'] },
      { symbol: 'Wh', name: 'Whiskey', group: 'grain', atomicNumber: 6, keywords: ['whiskey', 'whisky', 'irish whiskey'] },
      { symbol: 'Bb', name: 'Bourbon', group: 'grain', atomicNumber: 7, keywords: ['bourbon'] },
      { symbol: 'Ry', name: 'Rye', group: 'grain', atomicNumber: 8, keywords: ['rye', 'rye whiskey'] },
      { symbol: 'Sc', name: 'Scotch', group: 'grain', atomicNumber: 9, keywords: ['scotch', 'blended scotch', 'islay', 'speyside', 'highland'] },
      { symbol: 'Tq', name: 'Tequila', group: 'agave', atomicNumber: 10, keywords: ['tequila', 'blanco', 'reposado', 'añejo', 'anejo'] },
      { symbol: 'Mz', name: 'Mezcal', group: 'agave', atomicNumber: 11, keywords: ['mezcal', 'mescal'] },
      { symbol: 'Br', name: 'Brandy', group: 'grape', atomicNumber: 12, keywords: ['brandy'] },
      { symbol: 'Cg', name: 'Cognac', group: 'grape', atomicNumber: 13, keywords: ['cognac', 'vsop', 'hennessy', 'remy martin'] },
      { symbol: 'Ps', name: 'Pisco', group: 'grape', atomicNumber: 14, keywords: ['pisco'] },
      // Hidden (appear when user adds matching inventory)
      { symbol: 'Jw', name: 'Japanese Whisky', group: 'grain', atomicNumber: 15, keywords: ['japanese whisky', 'japanese whiskey', 'nikka', 'suntory', 'hibiki', 'yamazaki', 'hakushu'], hidden: true },
      { symbol: 'Ar', name: 'Armagnac', group: 'grape', atomicNumber: 16, keywords: ['armagnac'], hidden: true },
      { symbol: 'Cd', name: 'Calvados', group: 'grape', atomicNumber: 17, keywords: ['calvados', 'apple brandy', 'applejack'], hidden: true },
      { symbol: 'Aq', name: 'Aquavit', group: 'botanical', atomicNumber: 18, keywords: ['aquavit', 'akvavit'], hidden: true },
      { symbol: 'Gp', name: 'Grappa', group: 'grape', atomicNumber: 19, keywords: ['grappa'], hidden: true },
      { symbol: 'So', name: 'Soju', group: 'neutral', atomicNumber: 20, keywords: ['soju'], hidden: true },
      { symbol: 'Bj', name: 'Baijiu', group: 'grain', atomicNumber: 21, keywords: ['baijiu'], hidden: true },
      { symbol: 'Gv', name: 'Genever', group: 'juniper', atomicNumber: 22, keywords: ['genever', 'jenever'], hidden: true },
    ],
  },
  {
    title: 'LIQUEURS',
    elements: [
      // Always visible (core liqueurs)
      { symbol: 'Ol', name: 'Orange Liqueur', group: 'sugar', atomicNumber: 23, keywords: ['orange liqueur', 'triple sec', 'cointreau', 'grand marnier', 'curacao', 'curaçao'] },
      { symbol: 'Cf', name: 'Coffee Liqueur', group: 'sugar', atomicNumber: 24, keywords: ['coffee liqueur', 'kahlua', 'mr black', 'espresso liqueur'] },
      { symbol: 'Am', name: 'Amaretto', group: 'sugar', atomicNumber: 25, keywords: ['amaretto', 'almond liqueur', 'disaronno'] },
      { symbol: 'Bn', name: 'Banana Liqueur', group: 'sugar', atomicNumber: 26, keywords: ['banana liqueur', 'creme de banane'] },
      { symbol: 'Ms', name: 'Maraschino', group: 'sugar', atomicNumber: 27, keywords: ['maraschino', 'luxardo maraschino'] },
      { symbol: 'El', name: 'Elderflower', group: 'sugar', atomicNumber: 28, keywords: ['elderflower', 'st germain', 'st. germain', 'elderflower liqueur'] },
      { symbol: 'Cs', name: 'Crème de Cassis', group: 'sugar', atomicNumber: 29, keywords: ['cassis', 'creme de cassis', 'crème de cassis', 'blackcurrant liqueur'] },
      { symbol: 'Co', name: 'Crème de Cacao', group: 'sugar', atomicNumber: 30, keywords: ['cacao', 'creme de cacao', 'crème de cacao', 'chocolate liqueur'] },
      { symbol: 'Cv', name: 'Crème de Violette', group: 'sugar', atomicNumber: 31, keywords: ['violette', 'creme de violette', 'crème de violette', 'violet liqueur'], hidden: true },
      { symbol: 'Mn', name: 'Crème de Menthe', group: 'sugar', atomicNumber: 32, keywords: ['menthe', 'creme de menthe', 'crème de menthe', 'mint liqueur'] },
      { symbol: 'Ct', name: 'Chartreuse', group: 'sugar', atomicNumber: 33, keywords: ['chartreuse', 'green chartreuse', 'yellow chartreuse'] },
      // Hidden (appear when user adds matching inventory)
      { symbol: 'Be', name: 'Bénédictine', group: 'sugar', atomicNumber: 34, keywords: ['benedictine', 'bénédictine', 'b&b'], hidden: true },
      { symbol: 'Dr', name: 'Drambuie', group: 'sugar', atomicNumber: 35, keywords: ['drambuie'], hidden: true },
      { symbol: 'Fq', name: 'Frangelico', group: 'sugar', atomicNumber: 36, keywords: ['frangelico', 'hazelnut liqueur'], hidden: true },
      { symbol: 'Gl', name: 'Galliano', group: 'sugar', atomicNumber: 37, keywords: ['galliano'], hidden: true },
      { symbol: 'Cm', name: 'Chambord', group: 'sugar', atomicNumber: 38, keywords: ['chambord', 'raspberry liqueur'], hidden: true },
      { symbol: 'Mi', name: 'Midori', group: 'sugar', atomicNumber: 39, keywords: ['midori', 'melon liqueur'], hidden: true },
      { symbol: 'Ic', name: 'Irish Cream', group: 'dairy', atomicNumber: 40, keywords: ['irish cream', 'baileys', "bailey's"], hidden: true },
      { symbol: 'Fa', name: 'Falernum', group: 'sugar', atomicNumber: 41, keywords: ['falernum', 'velvet falernum'], hidden: true },
      { symbol: 'Ad', name: 'Allspice Dram', group: 'sugar', atomicNumber: 42, keywords: ['allspice dram', 'pimento dram', 'st elizabeth'], hidden: true },
      { symbol: 'Pe', name: 'Crème de Pêche', group: 'sugar', atomicNumber: 43, keywords: ['peche', 'peach liqueur', 'creme de peche', 'peach schnapps'], hidden: true },
      { symbol: 'Mu', name: 'Crème de Mûre', group: 'sugar', atomicNumber: 44, keywords: ['mure', 'blackberry liqueur', 'creme de mure'], hidden: true },
      { symbol: 'Lm', name: 'Limoncello', group: 'sugar', atomicNumber: 45, keywords: ['limoncello'], hidden: true },
      { symbol: 'Sg', name: 'Sloe Gin', group: 'sugar', atomicNumber: 46, keywords: ['sloe gin'], hidden: true },
      { symbol: 'Ch', name: 'Cherry Heering', group: 'sugar', atomicNumber: 47, keywords: ['cherry heering', 'cherry liqueur', 'heering'], hidden: true },
    ],
  },
  {
    title: 'CITRUS & ACIDS',
    elements: [
      // Always visible (core citrus)
      { symbol: 'Li', name: 'Lime', group: 'acid', atomicNumber: 48, keywords: ['lime', 'lime juice', 'fresh lime'] },
      { symbol: 'Le', name: 'Lemon', group: 'acid', atomicNumber: 49, keywords: ['lemon', 'lemon juice', 'fresh lemon'] },
      { symbol: 'Or', name: 'Orange', group: 'acid', atomicNumber: 50, keywords: ['orange', 'orange juice', 'fresh orange'] },
      { symbol: 'Gf', name: 'Grapefruit', group: 'acid', atomicNumber: 51, keywords: ['grapefruit', 'grapefruit juice'] },
      { symbol: 'Pi', name: 'Pineapple', group: 'acid', atomicNumber: 52, keywords: ['pineapple', 'pineapple juice'] },
      { symbol: 'Pf', name: 'Passion Fruit', group: 'acid', atomicNumber: 53, keywords: ['passion fruit', 'passionfruit', 'passion fruit puree', 'passion fruit syrup', 'passionfruit syrup'] },
      // Hidden (appear when user adds matching inventory)
      { symbol: 'Cb', name: 'Cranberry', group: 'acid', atomicNumber: 54, keywords: ['cranberry', 'cranberry juice'], hidden: true },
      { symbol: 'Pg', name: 'Pomegranate', group: 'acid', atomicNumber: 55, keywords: ['pomegranate', 'pomegranate juice', 'pom'], hidden: true },
      { symbol: 'Yu', name: 'Yuzu', group: 'acid', atomicNumber: 56, keywords: ['yuzu', 'yuzu juice'], hidden: true },
      { symbol: 'Bo', name: 'Blood Orange', group: 'acid', atomicNumber: 57, keywords: ['blood orange', 'blood orange juice'], hidden: true },
      { symbol: 'Td', name: 'Tamarind', group: 'acid', atomicNumber: 58, keywords: ['tamarind', 'tamarind paste'], hidden: true },
      { symbol: 'Tj', name: 'Tomato', group: 'acid', atomicNumber: 59, keywords: ['tomato juice', 'tomato', 'clamato'], hidden: true },
    ],
  },
  {
    title: 'SWEETENERS',
    elements: [
      // Always visible (core sweeteners)
      { symbol: 'Ss', name: 'Simple Syrup', group: 'sugar', atomicNumber: 60, keywords: ['simple syrup', 'sugar syrup', '1:1 syrup', '2:1 syrup', 'rich simple'] },
      { symbol: 'Hn', name: 'Honey', group: 'sugar', atomicNumber: 61, keywords: ['honey', 'honey syrup'] },
      { symbol: 'Av', name: 'Agave Syrup', group: 'sugar', atomicNumber: 62, keywords: ['agave syrup', 'agave nectar', 'blue agave syrup'] },
      { symbol: 'Gr', name: 'Grenadine', group: 'sugar', atomicNumber: 63, keywords: ['grenadine', 'pomegranate syrup'] },
      { symbol: 'Og', name: 'Orgeat', group: 'sugar', atomicNumber: 64, keywords: ['orgeat', 'almond syrup'] },
      { symbol: 'Dm', name: 'Demerara', group: 'sugar', atomicNumber: 65, keywords: ['demerara', 'demerara syrup', 'brown sugar syrup'] },
      { symbol: 'Ma', name: 'Maple', group: 'sugar', atomicNumber: 66, keywords: ['maple', 'maple syrup'] },
      { symbol: 'Ci', name: 'Cinnamon Syrup', group: 'sugar', atomicNumber: 67, keywords: ['cinnamon syrup'] },
      // Hidden (appear when user adds matching inventory)
      { symbol: 'Gs', name: 'Ginger Syrup', group: 'sugar', atomicNumber: 68, keywords: ['ginger syrup'], hidden: true },
      { symbol: 'Va', name: 'Vanilla Syrup', group: 'sugar', atomicNumber: 69, keywords: ['vanilla syrup'], hidden: true },
      { symbol: 'Lv', name: 'Lavender Syrup', group: 'sugar', atomicNumber: 70, keywords: ['lavender syrup'], hidden: true },
      { symbol: 'Rs', name: 'Rose Syrup', group: 'sugar', atomicNumber: 71, keywords: ['rose syrup', 'rose water'], hidden: true },
      { symbol: 'Hb', name: 'Hibiscus Syrup', group: 'sugar', atomicNumber: 72, keywords: ['hibiscus syrup', 'hibiscus'], hidden: true },
      { symbol: 'Rb', name: 'Raspberry Syrup', group: 'sugar', atomicNumber: 73, keywords: ['raspberry syrup'], hidden: true },
      { symbol: 'Cy', name: 'Cane Syrup', group: 'sugar', atomicNumber: 74, keywords: ['cane syrup'], hidden: true },
    ],
  },
  {
    title: 'BITTERS & BOTANICALS',
    elements: [
      // Always visible (core bitters/botanicals)
      { symbol: 'An', name: 'Angostura', group: 'botanical', atomicNumber: 75, keywords: ['angostura', 'angostura bitters', 'aromatic bitters'] },
      { symbol: 'Ob', name: 'Orange Bitters', group: 'botanical', atomicNumber: 76, keywords: ['orange bitters', 'regans orange'] },
      { symbol: 'Py', name: "Peychaud's", group: 'botanical', atomicNumber: 77, keywords: ['peychauds', "peychaud's", 'peychaud'] },
      { symbol: 'Cp', name: 'Campari', group: 'botanical', atomicNumber: 78, keywords: ['campari'] },
      { symbol: 'Ap', name: 'Aperol', group: 'botanical', atomicNumber: 79, keywords: ['aperol'] },
      { symbol: 'Sv', name: 'Sweet Vermouth', group: 'botanical', atomicNumber: 80, keywords: ['sweet vermouth', 'vermouth rosso', 'carpano', 'antica formula', 'cocchi vermouth'] },
      { symbol: 'Dv', name: 'Dry Vermouth', group: 'botanical', atomicNumber: 81, keywords: ['dry vermouth', 'vermouth dry', 'dolin dry', 'noilly prat'] },
      { symbol: 'Fe', name: 'Fernet', group: 'botanical', atomicNumber: 82, keywords: ['fernet', 'fernet branca', 'fernet-branca'] },
      { symbol: 'Ab', name: 'Absinthe', group: 'botanical', atomicNumber: 83, keywords: ['absinthe', 'pastis', 'pernod', 'herbsaint'] },
      // Hidden (appear when user adds matching inventory)
      { symbol: 'Xb', name: 'Chocolate Bitters', group: 'botanical', atomicNumber: 84, keywords: ['chocolate bitters'], hidden: true },
      { symbol: 'Yb', name: 'Celery Bitters', group: 'botanical', atomicNumber: 85, keywords: ['celery bitters'], hidden: true },
      { symbol: 'Zb', name: 'Mole Bitters', group: 'botanical', atomicNumber: 86, keywords: ['mole bitters'], hidden: true },
      { symbol: 'Yr', name: 'Cynar', group: 'botanical', atomicNumber: 87, keywords: ['cynar', 'artichoke'], hidden: true },
      { symbol: 'Mo', name: 'Amaro Montenegro', group: 'botanical', atomicNumber: 88, keywords: ['montenegro', 'amaro montenegro'], hidden: true },
      { symbol: 'Ae', name: 'Amaro Averna', group: 'botanical', atomicNumber: 89, keywords: ['averna', 'amaro averna'], hidden: true },
      { symbol: 'Sz', name: 'Suze', group: 'botanical', atomicNumber: 90, keywords: ['suze', 'gentian'], hidden: true },
      { symbol: 'Lt', name: 'Lillet', group: 'botanical', atomicNumber: 91, keywords: ['lillet', 'lillet blanc', 'lillet rouge'], hidden: true },
      { symbol: 'Ca', name: 'Cocchi Americano', group: 'botanical', atomicNumber: 92, keywords: ['cocchi americano'], hidden: true },
      { symbol: 'Pu', name: 'Punt e Mes', group: 'botanical', atomicNumber: 93, keywords: ['punt e mes'], hidden: true },
      { symbol: 'Ao', name: 'Amaro', group: 'botanical', atomicNumber: 94, keywords: ['amaro'], hidden: true },
      { symbol: 'Nn', name: 'Amaro Nonino', group: 'botanical', atomicNumber: 95, keywords: ['nonino', 'amaro nonino'], hidden: true },
    ],
  },
  {
    title: 'MIXERS & OTHER',
    elements: [
      // Always visible (core mixers)
      { symbol: 'Sw', name: 'Soda Water', group: 'carbonation', atomicNumber: 96, keywords: ['soda', 'soda water', 'club soda', 'sparkling water', 'seltzer'] },
      { symbol: 'Tn', name: 'Tonic', group: 'carbonation', atomicNumber: 97, keywords: ['tonic', 'tonic water', 'indian tonic'] },
      { symbol: 'Gb', name: 'Ginger Beer', group: 'carbonation', atomicNumber: 98, keywords: ['ginger beer'] },
      { symbol: 'Cl', name: 'Cola', group: 'carbonation', atomicNumber: 99, keywords: ['cola', 'coke', 'coca-cola', 'pepsi'] },
      { symbol: 'Cr', name: 'Cream', group: 'dairy', atomicNumber: 100, keywords: ['cream', 'heavy cream', 'whipping cream', 'half and half'] },
      { symbol: 'Ew', name: 'Egg White', group: 'dairy', atomicNumber: 101, keywords: ['egg white', 'egg', 'aquafaba'] },
      { symbol: 'Ey', name: 'Egg Yolk', group: 'dairy', atomicNumber: 102, keywords: ['egg yolk', 'yolk'] },
      { symbol: 'Ml', name: 'Milk', group: 'dairy', atomicNumber: 103, keywords: ['milk', 'whole milk', 'oat milk'] },
      { symbol: 'Nc', name: 'Coconut Cream', group: 'dairy', atomicNumber: 104, keywords: ['coconut cream', 'cream of coconut', 'coco lopez', 'coconut milk'] },
      { symbol: 'Sp', name: 'Sparkling Wine', group: 'grape', atomicNumber: 105, keywords: ['champagne', 'prosecco', 'cava', 'sparkling wine', 'cremant'] },
      // Hidden (appear when user adds matching inventory)
      { symbol: 'Ge', name: 'Ginger Ale', group: 'carbonation', atomicNumber: 106, keywords: ['ginger ale'], hidden: true },
      { symbol: 'Cw', name: 'Coconut Water', group: 'carbonation', atomicNumber: 107, keywords: ['coconut water'], hidden: true },
      { symbol: 'Bx', name: 'Beer', group: 'grain', atomicNumber: 108, keywords: ['beer', 'lager', 'ale', 'ipa', 'stout', 'pilsner'], hidden: true },
      { symbol: 'Wn', name: 'Wine', group: 'grape', atomicNumber: 109, keywords: ['wine', 'red wine', 'white wine', 'rosé', 'rose wine'], hidden: true },
      { symbol: 'Es', name: 'Espresso', group: 'botanical', atomicNumber: 110, keywords: ['espresso', 'coffee', 'cold brew'], hidden: true },
      { symbol: 'Te', name: 'Tea', group: 'botanical', atomicNumber: 111, keywords: ['tea', 'black tea', 'green tea', 'earl grey', 'chai'], hidden: true },
    ],
  },
  {
    title: 'GARNISHES',
    elements: [
      // Always visible (common garnishes)
      { symbol: 'Mt', name: 'Fresh Mint', group: 'garnish', atomicNumber: 112, keywords: ['mint', 'fresh mint', 'spearmint', 'peppermint'] },
      { symbol: 'Bs', name: 'Fresh Basil', group: 'garnish', atomicNumber: 113, keywords: ['basil', 'fresh basil', 'thai basil'] },
      { symbol: 'Ro', name: 'Rosemary', group: 'garnish', atomicNumber: 114, keywords: ['rosemary', 'fresh rosemary'] },
      { symbol: 'Th', name: 'Thyme', group: 'garnish', atomicNumber: 115, keywords: ['thyme', 'fresh thyme'] },
      { symbol: 'Cu', name: 'Cucumber', group: 'garnish', atomicNumber: 116, keywords: ['cucumber'] },
      { symbol: 'Rh', name: 'Rhubarb', group: 'garnish', atomicNumber: 124, keywords: ['rhubarb', 'rhubarb syrup', 'rhubarb bitters'] },
      { symbol: 'Se', name: 'Sage', group: 'garnish', atomicNumber: 125, keywords: ['sage', 'fresh sage'] },
      { symbol: 'La', name: 'Lavender', group: 'garnish', atomicNumber: 126, keywords: ['lavender', 'dried lavender', 'lavender sprig'] },
      { symbol: 'Dl', name: 'Dill', group: 'garnish', atomicNumber: 127, keywords: ['dill', 'fresh dill'] },
      // Hidden (appear when user adds matching inventory)
      { symbol: 'Jp', name: 'Jalapeño', group: 'garnish', atomicNumber: 117, keywords: ['jalapeno', 'jalapeño', 'chili', 'chile', 'habanero'], hidden: true },
      { symbol: 'Ov', name: 'Olives', group: 'garnish', atomicNumber: 118, keywords: ['olive', 'olives', 'cocktail olive'], hidden: true },
      { symbol: 'Mc', name: 'Maraschino Cherry', group: 'garnish', atomicNumber: 119, keywords: ['maraschino cherry', 'luxardo cherry', 'brandied cherry', 'cocktail cherry'], hidden: true },
      { symbol: 'Tw', name: 'Citrus Twist', group: 'garnish', atomicNumber: 120, keywords: ['twist', 'peel', 'zest', 'orange peel', 'lemon peel', 'lemon twist', 'orange twist'], hidden: true },
      { symbol: 'Sr', name: 'Salt Rim', group: 'garnish', atomicNumber: 121, keywords: ['salt rim', 'tajin', 'li hing mui', 'rimming salt'], hidden: true },
      { symbol: 'Sx', name: 'Sugar Rim', group: 'garnish', atomicNumber: 122, keywords: ['sugar rim'], hidden: true },
      { symbol: 'Nb', name: 'Nutmeg', group: 'garnish', atomicNumber: 123, keywords: ['nutmeg', 'fresh nutmeg', 'grated nutmeg'], hidden: true },
      { symbol: 'Tg', name: 'Tarragon', group: 'garnish', atomicNumber: 128, keywords: ['tarragon'], hidden: true },
      { symbol: 'Cz', name: 'Cilantro', group: 'garnish', atomicNumber: 129, keywords: ['cilantro', 'coriander'], hidden: true },
      { symbol: 'Ce', name: 'Celery', group: 'garnish', atomicNumber: 130, keywords: ['celery'], hidden: true },
      { symbol: 'On', name: 'Cocktail Onion', group: 'garnish', atomicNumber: 131, keywords: ['cocktail onion', 'pickled onion', 'pearl onion'], hidden: true },
    ],
  },
  {
    title: 'FRUIT & PANTRY',
    elements: [
      // Hidden (appear when user adds matching inventory)
      { symbol: 'Al', name: 'Apple', group: 'acid', atomicNumber: 132, keywords: ['apple', 'apple juice', 'apple cider'], hidden: true },
      { symbol: 'Ba', name: 'Banana', group: 'acid', atomicNumber: 133, keywords: ['banana'], hidden: true },
      { symbol: 'Bk', name: 'Blackberry', group: 'acid', atomicNumber: 134, keywords: ['blackberry'], hidden: true },
      { symbol: 'Bu', name: 'Blueberry', group: 'acid', atomicNumber: 135, keywords: ['blueberry'], hidden: true },
      { symbol: 'Kq', name: 'Kumquat', group: 'acid', atomicNumber: 136, keywords: ['kumquat'], hidden: true },
      { symbol: 'Ph', name: 'Peach', group: 'acid', atomicNumber: 137, keywords: ['peach'], hidden: true },
      { symbol: 'Rp', name: 'Raspberry', group: 'acid', atomicNumber: 138, keywords: ['raspberry'], hidden: true },
      { symbol: 'Sf', name: 'Strawberry', group: 'acid', atomicNumber: 139, keywords: ['strawberry'], hidden: true },
      { symbol: 'Wm', name: 'Watermelon', group: 'acid', atomicNumber: 140, keywords: ['watermelon'], hidden: true },
      { symbol: 'Gi', name: 'Ginger', group: 'spice', atomicNumber: 141, keywords: ['ginger', 'fresh ginger', 'ginger root'], hidden: true },
      { symbol: 'Na', name: 'Salt', group: 'spice', atomicNumber: 142, keywords: ['salt', 'sea salt', 'kosher salt'], hidden: true },
      { symbol: 'Bp', name: 'Black Pepper', group: 'spice', atomicNumber: 143, keywords: ['black pepper', 'peppercorn'], hidden: true },
      { symbol: 'Cn', name: 'Cinnamon', group: 'spice', atomicNumber: 144, keywords: ['cinnamon', 'cinnamon stick'], hidden: true },
      { symbol: 'Ck', name: 'Cloves', group: 'spice', atomicNumber: 145, keywords: ['clove'], hidden: true },
      { symbol: 'Su', name: 'Sugar', group: 'spice', atomicNumber: 146, keywords: ['sugar', 'sugar cube', 'brown sugar'], hidden: true },
      { symbol: 'Xc', name: 'Chocolate', group: 'spice', atomicNumber: 147, keywords: ['chocolate', 'cocoa'], hidden: true },
      { symbol: 'Hs', name: 'Hot Sauce', group: 'spice', atomicNumber: 148, keywords: ['hot sauce', 'tabasco'], hidden: true },
      { symbol: 'Wo', name: 'Worcestershire', group: 'spice', atomicNumber: 149, keywords: ['worcestershire', 'worcestershire sauce'], hidden: true },
    ],
  },
];

/**
 * Flat array of all elements for easier searching
 */
export const ALL_ELEMENTS: PeriodicElement[] = PERIODIC_SECTIONS.flatMap(
  (section) => section.elements
);

/**
 * Get element by symbol
 */
export function getElementBySymbol(symbol: string): PeriodicElement | undefined {
  return ALL_ELEMENTS.find((el) => el.symbol.toLowerCase() === symbol.toLowerCase());
}

/**
 * Get all elements in a specific group
 */
export function getElementsByGroup(group: ElementGroup): PeriodicElement[] {
  return ALL_ELEMENTS.filter((el) => el.group === group);
}

/**
 * Get the stock count for an item (0 if undefined or negative)
 */
function getStockCount(item: { stock_number?: number }): number {
  if (item.stock_number === undefined || item.stock_number < 0) {
    return 0;
  }
  return item.stock_number;
}

/** Lower case without accents, curly quotes or hyphens, so "Crème" finds "creme" */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/-/g, ' ')
    .trim();
}

/** Whole words only, so "gin" isn't found in "ginger". "Limes" and "Cherries" count as lime and cherry. */
function wholeWord(keyword: string): RegExp {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const singularOrPlural = /[^aeiou]y$/.test(escaped) ? `${escaped.slice(0, -1)}(?:y|ies)` : `${escaped}(?:e?s)?`;
  return new RegExp(`\\b${singularOrPlural}\\b`, 'g');
}

/** Names that contain an element's keyword but are something else, by element symbol */
const ELEMENT_EXCLUSIONS: Record<string, string[]> = {
  Bx: ['root beer'],
  Or: ['triple sec', 'cointreau', 'grand marnier', 'curacao'],
  Dm: ['demerara rum', 'demerara overproof', 'overproof rum'],
};

/** More specific kinds of a general element. "Bourbon whiskey" is bourbon, and "Montenegro" typed as amaro is Montenegro. */
const KINDS_OF: Record<string, string[]> = {
  Rm: ['Ra', 'Cc'],
  Wh: ['Bb', 'Ry', 'Sc', 'Jw'],
  Gn: ['Sg', 'Gv'],
  Tq: ['Mz'],
  Br: ['Cg', 'Ps', 'Ar', 'Cd', 'Gp'],
  Ao: ['Cp', 'Ap', 'Fe', 'Yr', 'Mo', 'Ae', 'Nn'],
  Wn: ['Sp', 'Sv', 'Dv', 'Lt', 'Ca', 'Pu'],
  Sw: ['Tn', 'Gb', 'Cl', 'Ge'],
  Or: ['Bo'],
};

const isKindOf = (element: PeriodicElement, general: PeriodicElement): boolean =>
  KINDS_OF[general.symbol]?.includes(element.symbol) ?? false;

/** Ingredients that flavor other things: "Rosemary Syrup" is a syrup, not rosemary */
const INGREDIENT_CATEGORIES = new Set<AddModalPreFill['category']>(['pantry', 'garnish', 'mixer']);

interface ElementKeyword {
  element: PeriodicElement;
  keyword: string;
  pattern: RegExp;
}

let elementKeywords: ElementKeyword[] | null = null;

/** Built on first use, as the categories it needs are defined further down */
function getElementKeywords(): ElementKeyword[] {
  elementKeywords ??= ALL_ELEMENTS.flatMap((element) =>
    [...new Set([element.name, ...(element.keywords ?? [])].map(normalizeText))].map((keyword) => ({
      element,
      keyword,
      pattern: wholeWord(keyword),
    }))
  );
  return elementKeywords;
}

/** The element a name or a type describes */
function elementForText(rawText: string): PeriodicElement | null {
  const text = normalizeText(rawText);
  if (!text) return null;

  const lastWord = text.split(/\s+/).pop() ?? '';
  const madeInto = Object.hasOwn(CATEGORY_BY_LAST_WORD, lastWord) ? CATEGORY_BY_LAST_WORD[lastWord] : null;

  const matches: { element: PeriodicElement; end: number; length: number }[] = [];
  for (const { element, keyword, pattern } of getElementKeywords()) {
    const last = [...text.matchAll(pattern)].pop();
    if (!last) continue;
    if (ELEMENT_EXCLUSIONS[element.symbol]?.some((exclusion) => text.includes(exclusion))) continue;
    if (madeInto && !keyword.endsWith(lastWord)) {
      const { category } = elementToAddModalPreFill(element);
      if (category !== madeInto && INGREDIENT_CATEGORIES.has(category)) continue;
    }
    matches.push({ element, end: last.index + last[0].length, length: keyword.length });
  }
  if (matches.length === 0) return null;

  // The last ingredient named is what it is, and the words before it are the flavor: "Strawberry Rum" is rum.
  // Of two that end together, the longer one says more: "ginger ale" over "ale".
  matches.sort((a, b) => b.end - a.end || b.length - a.length);
  const main = matches[0].element;
  return matches.find(({ element }) => isKindOf(element, main))?.element ?? main;
}

const elementCache = new Map<string, PeriodicElement | null>();

/**
 * The one element an item belongs to.
 *
 * The type decides, unless the name is a more specific kind of it.
 *
 * @returns the element, or null when nothing is recognized (e.g. a bare brand name)
 *
 * @example
 * elementForItem({ name: 'Cruzan Strawberry Rum' })                  // Rum
 * elementForItem({ name: "Hendrick's", type: 'Gin' })                // Gin
 * elementForItem({ name: 'Buffalo Trace Bourbon', type: 'Whiskey' }) // Bourbon
 */
export function elementForItem(item: { name: string; type?: string | null }): PeriodicElement | null {
  const key = `${item.name}\n${item.type ?? ''}`;
  const cached = elementCache.get(key);
  if (cached !== undefined) return cached;

  const byName = elementForText(item.name);
  const byType = elementForText(item.type ?? '');
  const element = byType && !(byName && isKindOf(byName, byType)) ? byType : byName;

  // Names typed into the add form end up here too
  if (elementCache.size > 2000) elementCache.clear();
  elementCache.set(key, element);
  return element;
}

/** Whether an item belongs to an element */
export function itemMatchesElement(
  item: { name: string; type?: string | null },
  element: PeriodicElement
): boolean {
  return elementForItem(item)?.symbol === element.symbol;
}

/** Whether the user has an item of this element, in stock or not */
export function hasInventoryForElement(
  element: PeriodicElement,
  inventoryItems: Array<{ name: string; type?: string; stock_number?: number }>
): boolean {
  return inventoryItems.some((item) => itemMatchesElement(item, element));
}

/** Total stock of an element's items (0 if they are all out of stock) */
export function countInventoryForElement(
  element: PeriodicElement,
  inventoryItems: Array<{ name: string; type?: string; stock_number?: number }>
): number {
  return getInventoryForElement(element, inventoryItems).reduce((sum, item) => sum + getStockCount(item), 0);
}

/** The user's items of an element, in stock or not */
export function getInventoryForElement(
  element: PeriodicElement,
  inventoryItems: Array<{ name: string; type?: string; stock_number?: number }>
): Array<{ name: string; type?: string; stock_number?: number }> {
  return inventoryItems.filter((item) => itemMatchesElement(item, element));
}

/** Syrups and other sweeteners share the 'sugar' group with liqueurs */
const SWEETENER_ELEMENTS = new Set(
  PERIODIC_SECTIONS.find((section) => section.title === 'SWEETENERS')?.elements
);

/** Last words that settle the category, whatever flavor comes before them */
const CATEGORY_BY_LAST_WORD: Record<string, AddModalPreFill['category']> = {
  syrup: 'syrup',
  bitters: 'bitters',
  liqueur: 'liqueur',
  schnapps: 'liqueur',
  amaro: 'liqueur',
  vermouth: 'wine',
  sherry: 'wine',
  port: 'wine',
  madeira: 'wine',
};

/**
 * Guess an item's category from its name and type.
 *
 * @returns the category, or null when nothing is recognized (e.g. a bare brand name)
 *
 * @example
 * guessCategory('Tanqueray Gin')    // 'spirit'
 * guessCategory('Rosemary Syrup')   // 'syrup'
 * guessCategory("Hendrick's")       // null
 */
export function guessCategory(name: string, type?: string): AddModalPreFill['category'] | null {
  for (const text of [name, type ?? '']) {
    const lastWord = text.trim().toLowerCase().split(/\s+/).pop() ?? '';
    if (Object.hasOwn(CATEGORY_BY_LAST_WORD, lastWord)) {
      return CATEGORY_BY_LAST_WORD[lastWord];
    }
  }

  const element = elementForItem({ name, type });
  return element ? elementToAddModalPreFill(element).category : null;
}

/**
 * Pre-fill data for AddBottleModal when clicking a periodic element
 */
export interface AddModalPreFill {
  name: string;
  category: 'spirit' | 'liqueur' | 'wine' | 'beer' | 'bitters' | 'mixer' | 'syrup' | 'garnish' | 'pantry';
  type: string;
}

/**
 * Convert a periodic element to AddBottleModal pre-fill data
 * Used when user clicks an element to add a new bottle of that type
 */
export function elementToAddModalPreFill(element: PeriodicElement): AddModalPreFill {
  // Specific element symbol overrides (these take priority over group-based defaults)
  // Bitters should be 'bitters' category
  const bitterSymbols = ['An', 'Ob', 'Py', 'Xb', 'Yb', 'Zb'];
  // Vermouths and aromatized/fortified wines should be 'wine' category
  const wineSymbols = ['Sv', 'Dv', 'Lt', 'Ca', 'Pu', 'Sp', 'Wn'];
  // Beer should be 'beer' category
  const beerSymbols = ['Bx'];
  // Coffee/Tea should be 'pantry' category
  const pantrySymbols = ['Es', 'Te'];
  // Absinthe and aquavit are spirits despite being in the botanical group
  const spiritSymbols = ['Ab', 'Aq'];
  // Irish Cream is a liqueur despite being in dairy group
  const liqueurOverrideSymbols = ['Ic'];

  // Determine category - check specific overrides first, then fall back to group-based
  let category: AddModalPreFill['category'];

  if (bitterSymbols.includes(element.symbol)) {
    category = 'bitters';
  } else if (wineSymbols.includes(element.symbol)) {
    category = 'wine';
  } else if (beerSymbols.includes(element.symbol)) {
    category = 'beer';
  } else if (pantrySymbols.includes(element.symbol)) {
    category = 'pantry';
  } else if (spiritSymbols.includes(element.symbol)) {
    category = 'spirit';
  } else if (SWEETENER_ELEMENTS.has(element)) {
    category = 'syrup';
  } else if (liqueurOverrideSymbols.includes(element.symbol)) {
    category = 'liqueur';
  } else {
    // Fall back to group-based category assignment
    const spiritGroups: ElementGroup[] = ['agave', 'grain', 'cane', 'juniper', 'grape', 'neutral'];
    const isSpirit = spiritGroups.includes(element.group);

    if (isSpirit) {
      category = 'spirit';
    } else if (element.group === 'sugar') {
      category = 'liqueur';
    } else if (element.group === 'garnish') {
      category = 'garnish';
    } else if (element.group === 'carbonation') {
      category = 'mixer';
    } else if (element.group === 'dairy') {
      // Dairy items (cream, eggs, milk) go to pantry
      category = 'pantry';
    } else if (element.group === 'acid') {
      // Citrus/acids go to pantry, as in the API's auto-categorization
      category = 'pantry';
    } else if (element.group === 'botanical') {
      // Amaros, aperitivos, etc. are typically liqueurs
      category = 'liqueur';
    } else {
      category = 'pantry';
    }
  }

  return {
    name: element.name,
    category,
    type: element.name,
  };
}
