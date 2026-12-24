// Receipt reading: the final total wins, shop name, item list. Run: npx tsx scripts/test-receipt-parse.ts
import assert from 'node:assert/strict';
import { readReceipt, itemsNote, isMisreadTotal } from '../lib/receipt-parse';
import { suggestedAmounts } from '../components/more/ScanPage';
import { guessTitle } from '../lib/ocr';

// real phone OCR of a Pandamart checkout screenshot (status bar and a misread "Cash Rs. 4,352.29" included)
const panda = `5:30 wal FTE
< Checkout
Pandamart - Clifton New (KHI)
— C Cash Rs. 435229

Order summary
1x Susu Dry Baby Diapers Medium (Siz... Rs. 1,207.80
1x Susu Baby Wipes 80 Pieces Rs. 132.00
10x Nestle Milkpak Nestle Milkpak Tetra... Rs. 883.50
1x Nexton Baby Lotion 250ml Rs. 899.00
2x Coca Cola Bottle 1.51 Rs. 360.00
1x Hico Indulge Double Chocolate Ice Cr... Rs. 310.00
1x Cheetos Flamin Hot Rs. 100 Rs. 100.00
2x Super Crisp Catty Chins Cheese Rs. 60 Rs. 120.00
1x Slanty Chips Vegetable Rs. 30 Rs. 30.00
1x Kolson Slanty Sour Cream & Onion Rs.... Rs. 50.00
2x Cheetos Ocean Safari Cheese Rs. 20 Rs. 40.00
1x brightfarm Chili 50g - Sample Free
Subtotal Rs. 4,373.00
Standard delivery Rs. 169.00
Discount - Rs. 240.70
Packaging fee Rs. 30.00
Platform Fee Rs. 19.99
POS Eee Rs. 1.00
Total (incl. fees and tax) Rs. 4,352.29
See summary. Rs—4:5692:99`;

const r = readReceipt(panda);
assert.equal(r.total, 4352.29);
assert.equal(r.merchant, 'Pandamart');
assert.equal(r.category, 'Groceries');
assert.equal(r.items.length, 11);
assert.equal(r.items[0].name, '1x Susu Dry Baby Diapers Medium (Siz');
assert.equal(r.items[9].name, '1x Kolson Slanty Sour Cream & Onion');
const s = suggestedAmounts(panda);
assert.equal(s[0], 4352.29);
assert.ok(!s.includes(435229), 'misread total must be dropped');
assert.ok(isMisreadTotal(435229, 4352.29));
assert.ok(!isMisreadTotal(1207.8, 4352.29));
const short = itemsNote(r.items, 90);
assert.match(short, /^• 1x Susu Dry Baby Diapers Medium \(Siz — 1,207\.8\n/);
assert.match(short, /\n• … \+\d+$/);
assert.ok(short.length <= 100);
assert.equal(itemsNote(r.items).split('\n').length >= 8, true);
assert.equal(guessTitle(panda), 'Pandamart - Clifton New KHI');

// restaurant bill: grand total beats total, foodpanda -> Food & Dining
const resto = readReceipt(`Kolachi Restaurant\nChicken Karahi 1 1,800\nTotal 3,200\nGST 16% 512\nGrand Total 3,712\nThank you`);
assert.equal(resto.total, 3712);
const fp = readReceipt('foodpanda\nYour order from Cheezious\n2x Crown Crust 1,900\nTotal Rs. 2,150');
assert.equal(fp.merchant, 'Foodpanda');
assert.equal(fp.category, 'Food & Dining');
assert.equal(fp.total, 2150);

// bank SMS: balance is never the total
const sms = readReceipt('PKR 1,250 debited from A/C. Avl Balance PKR 45,000. Total charges 0');
assert.notEqual(sms.total, 45000);
// "Total items 12" is not money
assert.equal(readReceipt('Total items 12\nAmount payable 990').total, 990);
console.log('receipt-parse PASS');
