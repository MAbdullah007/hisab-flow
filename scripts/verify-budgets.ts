import assert from 'node:assert/strict';
import type { AppData } from '../lib/app-data';
import { computeBudgets } from '../components/more/BudgetsPage';
const data = {
  categories:[{id:1,name:'Food'},{id:2,parentId:1,name:'Lunch'},{id:3,name:'Rent'}],
  budgets:[1,2,null].map(categoryId=>({categoryId,amount:100,rollover:true})),
  transactions:[
    {type:'expense',categoryId:2,amount:20,date:'2026-12-01'},
    {type:'expense',categoryId:1,amount:30,date:'2026-12-02'},
    {type:'expense',categoryId:2,amount:90,date:'2026-11-02'},
    {type:'expense',categoryId:3,amount:5,date:'2026-12-03'},
    {type:'income',categoryId:2,amount:500,date:'2026-12-04'},
  ],
} as unknown as AppData;
assert.deepEqual(computeBudgets(data,'2026-12').map(b=>[b.spent,b.carry]),[[50,10],[20,10],[55,10]]);
console.log('PASS parent, child, overall and rollover');
