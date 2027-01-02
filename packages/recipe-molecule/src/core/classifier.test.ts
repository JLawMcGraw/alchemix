import { describe, it, expect } from 'vitest';
import {
  classifyIngredient,
  classifyIngredients,
  getDisplayLabel,
  getTypeName,
  calculateChaos,
} from './classifier';
import { parseIngredient } from './parser';
import type { ParsedIngredient, ClassifiedIngredient } from './types';

// Helper to create a parsed ingredient
function createParsed(name: string, amount: number | null = 1, unit: string | null = 'oz'): ParsedIngredient {
  return {
    raw: `${amount} ${unit} ${name}`,
    name,
    amount,
    unit,
    modifiers: [],
  };
}

describe('Ingredient Classifier', () => {
  describe('classifyIngredient', () => {
    describe('Spirits', () => {
      it('should classify bourbon as spirit', () => {
        const result = classifyIngredient(createParsed('bourbon'));
        expect(result.type).toBe('spirit');
      });

      it('should classify whiskey as spirit', () => {
        const result = classifyIngredient(createParsed('whiskey'));
        expect(result.type).toBe('spirit');
      });

      it('should classify vodka as spirit', () => {
        const result = classifyIngredient(createParsed('vodka'));
        expect(result.type).toBe('spirit');
      });

      it('should classify gin as spirit', () => {
        const result = classifyIngredient(createParsed('gin'));
        expect(result.type).toBe('spirit');
      });

      it('should classify rum as spirit', () => {
        const result = classifyIngredient(createParsed('white rum'));
        expect(result.type).toBe('spirit');
      });

      it('should classify demerara rum as spirit (type priority beats length)', () => {
        // "demerara rum" matches both "demerara" (sweet) and "rum" (spirit)
        // Both are single-word matches, but spirit has higher type priority
        const result = classifyIngredient(createParsed('demerara rum'));
        expect(result.type).toBe('spirit');
      });

      it('should classify tequila as spirit', () => {
        const result = classifyIngredient(createParsed('tequila'));
        expect(result.type).toBe('spirit');
      });

      it('should classify mezcal as spirit', () => {
        const result = classifyIngredient(createParsed('mezcal'));
        expect(result.type).toBe('spirit');
      });

      it('should classify cognac as spirit', () => {
        const result = classifyIngredient(createParsed('cognac'));
        expect(result.type).toBe('spirit');
      });

      it('should not classify virgin as spirit (word boundary)', () => {
        const result = classifyIngredient(createParsed('virgin colada mix'));
        expect(result.type).not.toBe('spirit');
      });
    });

    describe('Acids', () => {
      it('should classify lime juice as acid', () => {
        const result = classifyIngredient(createParsed('lime juice'));
        expect(result.type).toBe('acid');
      });

      it('should classify lemon juice as acid', () => {
        const result = classifyIngredient(createParsed('lemon juice'));
        expect(result.type).toBe('acid');
      });

      it('should classify grapefruit juice as acid', () => {
        const result = classifyIngredient(createParsed('grapefruit juice'));
        expect(result.type).toBe('acid');
      });

      it('should classify lime as acid', () => {
        const result = classifyIngredient(createParsed('lime'));
        expect(result.type).toBe('acid');
      });
    });

    describe('Sweets', () => {
      it('should classify simple syrup as sweet', () => {
        const result = classifyIngredient(createParsed('simple syrup'));
        expect(result.type).toBe('sweet');
      });

      it('should classify honey as sweet', () => {
        const result = classifyIngredient(createParsed('honey'));
        expect(result.type).toBe('sweet');
      });

      it('should classify agave as sweet', () => {
        const result = classifyIngredient(createParsed('agave syrup'));
        expect(result.type).toBe('sweet');
      });

      it('should classify grenadine as sweet', () => {
        const result = classifyIngredient(createParsed('grenadine'));
        expect(result.type).toBe('sweet');
      });

      it('should classify triple sec as liqueur', () => {
        const result = classifyIngredient(createParsed('triple sec'));
        expect(result.type).toBe('liqueur');
      });

      it('should classify cointreau as liqueur', () => {
        const result = classifyIngredient(createParsed('cointreau'));
        expect(result.type).toBe('liqueur');
      });

      it('should classify sugar as sweet', () => {
        const result = classifyIngredient(createParsed('sugar'));
        expect(result.type).toBe('sweet');
      });

      it('should classify blackberry liqueur as liqueur (not garnish)', () => {
        const result = classifyIngredient(createParsed('leopold brothers rocky mountain blackberry liqueur'));
        expect(result.type).toBe('liqueur');
      });

      it('should classify any liqueur as liqueur', () => {
        const result = classifyIngredient(createParsed('raspberry liqueur'));
        expect(result.type).toBe('liqueur');
      });

      it('should classify allspice dram as liqueur', () => {
        const result = classifyIngredient(createParsed('st elizabeth allspice dram'));
        expect(result.type).toBe('liqueur');
      });

      it('should classify drambuie as liqueur', () => {
        const result = classifyIngredient(createParsed('drambuie'));
        expect(result.type).toBe('liqueur');
      });

      it('should classify benedictine as liqueur', () => {
        const result = classifyIngredient(createParsed('benedictine'));
        expect(result.type).toBe('liqueur');
      });

      it('should classify galliano as liqueur', () => {
        const result = classifyIngredient(createParsed('galliano'));
        expect(result.type).toBe('liqueur');
      });
    });

    describe('Bitters', () => {
      it('should classify bitters as bitter', () => {
        const result = classifyIngredient(createParsed('bitters'));
        expect(result.type).toBe('bitter');
      });

      it('should classify angostura as bitter', () => {
        const result = classifyIngredient(createParsed('angostura bitters'));
        expect(result.type).toBe('bitter');
      });

      it('should classify campari as bitter', () => {
        const result = classifyIngredient(createParsed('campari'));
        expect(result.type).toBe('bitter');
      });

      it('should classify vermouth as wine', () => {
        const result = classifyIngredient(createParsed('dry vermouth'));
        expect(result.type).toBe('wine');
      });

      it('should classify fernet as bitter', () => {
        const result = classifyIngredient(createParsed('fernet-branca'));
        expect(result.type).toBe('bitter');
      });

      it('should classify green chartreuse as liqueur', () => {
        const result = classifyIngredient(createParsed('green chartreuse'));
        expect(result.type).toBe('liqueur');
      });

      it('should classify yellow chartreuse as liqueur', () => {
        const result = classifyIngredient(createParsed('yellow chartreuse'));
        expect(result.type).toBe('liqueur');
      });
    });

    describe('Salt', () => {
      it('should classify salt as salt', () => {
        const result = classifyIngredient(createParsed('salt'));
        expect(result.type).toBe('salt');
      });

      it('should classify kosher salt as salt', () => {
        const result = classifyIngredient(createParsed('kosher salt'));
        expect(result.type).toBe('salt');
      });

      it('should classify hot sauce as salt', () => {
        const result = classifyIngredient(createParsed('hot sauce'));
        expect(result.type).toBe('salt');
      });
    });

    describe('Dilution', () => {
      it('should classify soda water as dilution', () => {
        const result = classifyIngredient(createParsed('soda water'));
        expect(result.type).toBe('dilution');
      });

      it('should classify tonic as dilution', () => {
        const result = classifyIngredient(createParsed('tonic water'));
        expect(result.type).toBe('dilution');
      });

      it('should classify ginger beer as dilution', () => {
        const result = classifyIngredient(createParsed('ginger beer'));
        expect(result.type).toBe('dilution');
      });

      it('should classify ice as dilution', () => {
        const result = classifyIngredient(createParsed('ice'));
        expect(result.type).toBe('dilution');
      });

      it('should classify champagne as wine', () => {
        const result = classifyIngredient(createParsed('Champagne'));
        expect(result.type).toBe('wine');
      });

      it('should classify prosecco as wine', () => {
        const result = classifyIngredient(createParsed('Prosecco'));
        expect(result.type).toBe('wine');
      });

      it('should classify sparkling wine as wine', () => {
        const result = classifyIngredient(createParsed('sparkling wine'));
        expect(result.type).toBe('wine');
      });

      it('should classify cava as wine', () => {
        const result = classifyIngredient(createParsed('Cava'));
        expect(result.type).toBe('wine');
      });
    });

    describe('Garnish', () => {
      it('should classify mint as garnish', () => {
        const result = classifyIngredient(createParsed('mint sprig'));
        expect(result.type).toBe('garnish');
      });

      it('should classify cherry as garnish', () => {
        const result = classifyIngredient(createParsed('cherry'));
        expect(result.type).toBe('garnish');
      });

      it('should classify maraschino cherry as garnish (compound match beats single word)', () => {
        // "maraschino cherry" should match as garnish, not sweet
        // The compound keyword "maraschino cherry" scores higher than single "maraschino"
        const result = classifyIngredient(createParsed('maraschino cherry'));
        expect(result.type).toBe('garnish');
      });

      it('should classify luxardo cherry as garnish', () => {
        const result = classifyIngredient(createParsed('luxardo cherry'));
        expect(result.type).toBe('garnish');
      });

      it('should classify brandied cherry as garnish', () => {
        const result = classifyIngredient(createParsed('brandied cherry'));
        expect(result.type).toBe('garnish');
      });

      it('should classify orange peel as garnish', () => {
        const result = classifyIngredient(createParsed('orange peel'));
        expect(result.type).toBe('garnish');
      });

      it('should classify lime wheel as garnish (compound match)', () => {
        // "lime wheel" compound keyword in garnish beats single "lime" in acid
        const result = classifyIngredient(createParsed('lime wheel'));
        expect(result.type).toBe('garnish');
      });

      it('should classify wheel garnish as garnish', () => {
        const result = classifyIngredient(createParsed('wheel garnish'));
        expect(result.type).toBe('garnish');
      });

      it('should classify olive as garnish', () => {
        const result = classifyIngredient(createParsed('olive'));
        expect(result.type).toBe('garnish');
      });

      it('should classify cucumber as garnish', () => {
        const result = classifyIngredient(createParsed('cucumber slice'));
        expect(result.type).toBe('garnish');
      });
    });

    describe('Dairy', () => {
      it('should classify cream as dairy', () => {
        const result = classifyIngredient(createParsed('heavy cream'));
        expect(result.type).toBe('dairy');
      });

      it('should classify milk as dairy', () => {
        const result = classifyIngredient(createParsed('milk'));
        expect(result.type).toBe('dairy');
      });

      it('should classify coconut cream as dairy', () => {
        const result = classifyIngredient(createParsed('coconut cream'));
        expect(result.type).toBe('dairy');
      });
    });

    describe('Egg', () => {
      it('should classify egg white as egg', () => {
        const result = classifyIngredient(createParsed('egg white'));
        expect(result.type).toBe('egg');
      });

      it('should classify whole egg as egg', () => {
        const result = classifyIngredient(createParsed('whole egg'));
        expect(result.type).toBe('egg');
      });

      it('should classify aquafaba as egg', () => {
        const result = classifyIngredient(createParsed('aquafaba'));
        expect(result.type).toBe('egg');
      });
    });

    describe('Real recipe lines', () => {
      it.each([
        // The word that says what it is decides
        ['2 dashes Fee Brothers Whiskey Barrel-Aged Bitters', 'bitter'],
        ['2 ounces lemon peel-infused rum', 'spirit'],
        ['2 ounces ancho chile–infused Dolin Rouge vermouth', 'wine'],
        ['1 ounce rum infused with cinnamon', 'spirit'],
        ['2 oz Brown butter–washed rye', 'spirit'],
        ['½ oz Orange peel demerara syrup', 'sweet'],
        ['¾ oz Aperitivo', 'bitter'],
        ['1/2 ounce black pepper syrup', 'sweet'],
        ['1 ounce cherry liqueur', 'liqueur'],
        ['1 ounce Fuji apple juice', 'acid'],
        ['3/4 ounce honey mix (see page 226)', 'sweet'],
        ["1 ounce Suze Saveur d'Autrefois liqueur", 'bitter'],
        // Accents, dots and hyphens don't matter
        ['3/4 ounce St-Germain', 'liqueur'],
        ['3/4 ounce St. Germain', 'liqueur'],
        ['1/2 ounce Crème Yvette', 'liqueur'],
        // A maker of both cognac and curaçao
        ['1 1/2 ounces Pierre Ferrand Ambre Cognac', 'spirit'],
        ['1/2 ounce Pierre Ferrand Dry Curaçao', 'liqueur'],
        ['1 ounce Laird’s apple brandy', 'spirit'],
        ['1/4 ounce Massenez Kirsch Vieux Cherry Brandy', 'spirit'],
        ['1/2 ounce apricot brandy', 'liqueur'],
        ['3/4 ounce cream sherry', 'wine'],
        ['3 drops rose water', 'other'],
        ['8 raspberries', 'garnish'],
        ['3/4 ounce Bergerac Mix', 'other'],
      ])('%s is %s', (line, type) => {
        expect(classifyIngredient(parseIngredient(line)).type).toBe(type);
      });
    });

    describe('Amount of a spirit', () => {
      it.each([
        ['1 dash absinthe', 'accent'],
        ['absinthe rinse', 'accent'],
        ['1 teaspoon Pernod', 'accent'],
        ['5 ml mezcal', 'accent'],
        ['1/4 ounce overproof rum', 'spirit'],
        ['2 ounces gin', 'spirit'],
        ['Bourbon', 'spirit'],
        // Only a spirit loses its ring
        ['1 teaspoon Cointreau', 'liqueur'],
      ])('%s is %s', (line, type) => {
        expect(classifyIngredient(parseIngredient(line)).type).toBe(type);
      });

      it('labels a dash of spirit Sp, and a pour by its name', () => {
        expect(getDisplayLabel('pernod', 'accent').label).toBe('Sp');
        expect(getDisplayLabel('pernod').label).toBe('ABSINTHE');
      });
    });

    describe('Unknown ingredients', () => {
      it('should say so when it does not know an ingredient', () => {
        const result = classifyIngredient(createParsed('mysterious ingredient'));
        expect(result.type).toBe('other');
      });
    });

    describe('Fuzzy matching', () => {
      it('should detect juice as acid via fuzzy match', () => {
        const result = classifyIngredient(createParsed('watermelon juice'));
        expect(result.type).toBe('acid');
      });

      it('should detect syrup as sweet via fuzzy match', () => {
        const result = classifyIngredient(createParsed('hibiscus syrup'));
        expect(result.type).toBe('sweet');
      });

      it('should classify a fruit liqueur as liqueur', () => {
        const result = classifyIngredient(createParsed('apricot liqueur'));
        expect(result.type).toBe('liqueur');
      });

      it('should detect aged spirits via fuzzy match', () => {
        const result = classifyIngredient(createParsed('barrel aged spirit'));
        expect(result.type).toBe('spirit');
      });
    });

    describe('Color assignment', () => {
      it('should assign color based on type', () => {
        const result = classifyIngredient(createParsed('bourbon'));
        expect(result.color).toBeDefined();
        expect(typeof result.color).toBe('string');
      });

      it('should have different colors for different types', () => {
        const spirit = classifyIngredient(createParsed('bourbon'));
        const acid = classifyIngredient(createParsed('lime juice'));
        const sweet = classifyIngredient(createParsed('simple syrup'));

        expect(spirit.color).not.toBe(acid.color);
        expect(acid.color).not.toBe(sweet.color);
      });
    });
  });

  describe('classifyIngredients', () => {
    it('should classify multiple ingredients', () => {
      const parsed: ParsedIngredient[] = [
        createParsed('bourbon'),
        createParsed('lime juice'),
        createParsed('simple syrup'),
      ];

      const results = classifyIngredients(parsed);

      expect(results).toHaveLength(3);
      expect(results[0].type).toBe('spirit');
      expect(results[1].type).toBe('acid');
      expect(results[2].type).toBe('sweet');
    });

    it('should handle empty array', () => {
      const results = classifyIngredients([]);
      expect(results).toHaveLength(0);
    });
  });

  describe('getDisplayLabel', () => {
    describe('Spirits', () => {
      it('should return spirit name for bourbon', () => {
        const result = getDisplayLabel('bourbon');
        expect(result.label).toBe('WHISKEY');
      });

      it('should return spirit name for gin', () => {
        const result = getDisplayLabel('london dry gin');
        expect(result.label).toBe('GIN');
      });

      it('should return spirit name for rum', () => {
        const result = getDisplayLabel('white rum');
        expect(result.label).toBe('RUM');
      });

      it('should return spirit name for tequila', () => {
        const result = getDisplayLabel('blanco tequila');
        expect(result.label).toBe('TEQUILA');
      });

      it('should return BRANDY for cognac', () => {
        const result = getDisplayLabel('cognac');
        expect(result.label).toBe('BRANDY');
      });
    });

    describe('Non-spirits', () => {
      it('should return Ac for acids', () => {
        const result = getDisplayLabel('lime juice');
        expect(result.label).toBe('Ac');
      });

      it('should return Sw for sweets', () => {
        const result = getDisplayLabel('simple syrup');
        expect(result.label).toBe('Sw');
      });

      it('should return Bt for bitters', () => {
        const result = getDisplayLabel('angostura bitters');
        expect(result.label).toBe('Bt');
      });

      it('should return Na for salt', () => {
        const result = getDisplayLabel('salt');
        expect(result.label).toBe('Na');
      });

      it('should return Mx for dilution', () => {
        const result = getDisplayLabel('soda water');
        expect(result.label).toBe('Mx');
      });

      it('should return Ga for garnish', () => {
        const result = getDisplayLabel('mint sprig');
        expect(result.label).toBe('Ga');
      });

      it('should return Da for dairy', () => {
        const result = getDisplayLabel('heavy cream');
        expect(result.label).toBe('Da');
      });

      it('should return Eg for egg', () => {
        const result = getDisplayLabel('egg white');
        expect(result.label).toBe('Eg');
      });
    });
  });

  describe('getTypeName', () => {
    it('should return Spirit for spirit type', () => {
      expect(getTypeName('spirit')).toBe('Spirit');
    });

    it('should return Acid for acid type', () => {
      expect(getTypeName('acid')).toBe('Acid');
    });

    it('should return Sweet for sweet type', () => {
      expect(getTypeName('sweet')).toBe('Sweet');
    });

    it('should return Bitter for bitter type', () => {
      expect(getTypeName('bitter')).toBe('Bitter');
    });

    it('should return Salt for salt type', () => {
      expect(getTypeName('salt')).toBe('Salt');
    });

    it('should return Mixer for dilution type', () => {
      expect(getTypeName('dilution')).toBe('Mixer');
    });

    it('should return Garnish for garnish type', () => {
      expect(getTypeName('garnish')).toBe('Garnish');
    });

    it('should return Dairy for dairy type', () => {
      expect(getTypeName('dairy')).toBe('Dairy');
    });

    it('should return Egg for egg type', () => {
      expect(getTypeName('egg')).toBe('Egg');
    });
  });

  describe('calculateChaos', () => {
    it('should return low chaos for common ingredients', () => {
      const ingredients: ClassifiedIngredient[] = [
        { ...createParsed('vodka'), type: 'spirit', color: '#fff' },
        { ...createParsed('lime juice'), type: 'acid', color: '#fff' },
        { ...createParsed('simple syrup'), type: 'sweet', color: '#fff' },
      ];

      const chaos = calculateChaos(ingredients);
      expect(chaos).toBeLessThan(0.5);
    });

    it('should return higher chaos for uncommon ingredients', () => {
      const ingredients: ClassifiedIngredient[] = [
        { ...createParsed('aquavit'), type: 'spirit', color: '#fff' },
        { ...createParsed('hibiscus syrup'), type: 'sweet', color: '#fff' },
        { ...createParsed('szechuan peppercorn'), type: 'garnish', color: '#fff' },
      ];

      const chaos = calculateChaos(ingredients);
      expect(chaos).toBeGreaterThan(0.5);
    });

    it('should return value between 0.2 and 0.8', () => {
      const ingredients: ClassifiedIngredient[] = [
        { ...createParsed('bourbon'), type: 'spirit', color: '#fff' },
      ];

      const chaos = calculateChaos(ingredients);
      expect(chaos).toBeGreaterThanOrEqual(0.2);
      expect(chaos).toBeLessThanOrEqual(0.8);
    });

    it('should handle empty array', () => {
      const chaos = calculateChaos([]);
      expect(chaos).toBeGreaterThanOrEqual(0.2);
      expect(chaos).toBeLessThanOrEqual(0.8);
    });
  });
});
