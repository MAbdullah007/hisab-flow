// CORE lexicon: Pakistani + English money words -> default category NAME.
// Multi-word terms use "_" (matched against joined bigrams/trigrams).
// Strong terms (items, brands, services) weigh 2, weak/generic terms weigh 1.
import { phoneticKey, wordSet } from './normalize.ts';

export type CatKind = 'expense' | 'income';

interface Group {
  name: string;
  kind: CatKind;
  icon: string;
  strong: string;
  weak?: string;
}


// ---- medical (Pakistan): shared by the Health group and its built-in sub keys
const MED_LAB = `lab lab_test lab_tests labs laboratory test tests blood_test blood_tests dow_lab chughtai chughtai_lab essa_lab
aku_lab akuh aga_khan_lab agha_khan_lab excel_lab idc islamabad_diagnostic citi_lab city_lab alkhidmat_lab al_khidmat_lab
shaukat_khanum_lab test_report report reports cbc cbc_test lft lfts lft_test rft rfts kft kfts lipid lipids lipid_profile
lipid_test cholesterol cholesterol_test creatinine creatinine_test uric_acid uric_acid_test sugar_test blood_sugar fasting_sugar
random_sugar fasting_blood_sugar glucose_test blood_glucose hba1c tsh thyroid thyroid_test t3 t4 vitamin_d vitamin_d_test
vitamin_d3_test vit_d b12 b12_test vitamin_b12 urine_test urine_dr urine_re urine_culture stool_test culture_test blood_culture
typhoid typhoid_test widal widal_test typhidot dengue dengue_test ns1 malaria malaria_test mp_test hepatitis hepatitis_test
hbsag hcv hcv_test hbv pcr pcr_test covid covid_test corona_test ecg ekg echo echocardiography ultrasound sonography xray x_ray
ct_scan ctscan scan mri mammography biopsy esr crp hemoglobin haemoglobin bp_check bp_checkup allergy_test pregnancy_test
iron_test ferritin psa electrolytes`;
const MED_MEDS = `dawai dawa medicine medicines meds tablet tablets goli goliyan syrup capsule capsules injection teeka drip
panadol panadol_extra calpol brufen disprin augmentin flagyl risek gravinate ors cough_syrup arinac softin insulin vitamins
vitamin multivitamin calcium cac1000 cac_1000 surbex neurobion amoxil ponstan omeprazole nexum motilium entamizole septran
velosef ciproxin cipro azomax zithromax klaricid leflox ventolin inhaler ointment eye_drops ear_drops nasal_spray antibiotic
antibiotics painkiller pain_killer glucophage metformin concor loprin lipitor norvasc decolgen rigix polyfax betnovate
vitamin_d3 d3 iron_tablets folic_acid pharmacy chemist medical_store medical_shop dvago servaid fazal_din clinix d_watson
dwatson shaheen_chemist green_plus`;
const MED_DOCTOR = `doctor dr daktar daaktar clinic doctor_fees doctor_fee doctor_ki_fees checkup checkups check_up consultation
consultant opd dentist dental teeth daant tooth eye_doctor eye_specialist specialist child_specialist skin_specialist
dermatologist gynae gynae_doctor gynecologist ent_specialist physio physiotherapy physiotherapist psychiatrist psychologist
therapist teeth_cleaning scaling root_canal braces filling_teeth nutritionist dietitian cardiologist neurologist orthopedic marham oladoc sehat_kahani online_consultation`;
const MED_HOSPITAL = `hospital haspatal aspatal hospital_bill emergency icu operation surgery c_section shifa shifa_hospital ziauddin
liaquat_national indus_hospital jinnah_hospital services_hospital mayo_hospital pims doctors_hospital hameed_latif evercare
south_city aku_hospital aga_khan_hospital agha_khan_hospital national_hospital delivery_hospital`;

const GROUPS: Group[] = [
  {
    name: 'Tea & Snacks',
    kind: 'expense',
    icon: 'Coffee',
    strong: `chai tea doodh_patti doodhpatti kashmiri_chai pink_chai green_tea qehwa kahwa kehwa coffee cofee kaafi
cappuccino latte espresso nescafe karak karak_chai dhaba_chai samosa samose samosay samosey samoosa pakora pakore
pakoray pakode pakoda bhajia biscuit biscuits biskut biskit cookies cookie rusk rusks cake pastry pastries patties
pattie patty puff chips lays kurkure nimko namkeen chaat dahi_bhalle dahi_baray gol_gappay golgappe golgappa pani_puri
jalebi jalebiyan mithai mithaai gulab_jamun ras_malai rasmalai barfi laddu ladoo halwa gajar_halwa ice_cream icecream
kulfi falooda faluda juice juices jus shake milkshake lassi lassi_ sharbat rooh_afza cold_drink colddrink coke pepsi
sprite fanta 7up dew mountain_dew sting redbull red_bull energy_drink soda nimbu_pani lemonade candy toffee toffees
chocolate chocolates dairy_milk kitkat snickers popcorn makai bhutta chane_chaat fruit_chaat paan pan gutka supari
sweets snacks snack shawarma_roll paratha_roll roll rolls bun_kabab bun_kebab anda_shami egg_shami burger_stall
cutlets cutlet spring_rolls dumplings fries french_fries nuggets donut donuts doughnut croissant muffin brownie
waffles waffle tuck_shop canteen cafe café dhaba khokha tapri tea_stall chai_khana peanuts moongphali choley_chaat
papad sandwich sandwiches club_sandwich tikki aloo_tikki corn_cup bhel breakfast_snack mints gum
chewing_gum bubble_gum slanty super_crisp kolson peek_freans tuc gala zeera_plus candi prince oreo
gloria_jeans starbucks tim_hortons dunkin dunkin_donuts chaaye_khana chai_shai tea_shop coffee_shop bakery jalal_sons
dalmoth doodh_soda`,
    weak: `snacks_ meetha mitha thanda garam`,
  },
  {
    name: 'Food & Dining',
    kind: 'expense',
    icon: 'Utensils',
    strong: `khana khaana khane food lunch dinner breakfast nashta nashtah nashta_hotel restaurant resturant restaurent hotel_khana dhaba_khana
biryani biriyani biryaani briyani pulao pullao palao karahi karhai kadahi qorma korma nihari nahari haleem haleem_
paye paya siri_paye kabab kebab kababs kebabs seekh_kabab seekh_kebab chapli_kabab chapli tikka tikkay boti malai_boti
bbq barbecue barbeque sajji shawarma shwarma burger burgers zinger pizza pizzas pasta noodles chowmein chow_mein
chinese manchurian fried_rice soup sushi steak broast broasted fried_chicken chicken_karahi mutton_karahi handi
daal_chawal dal_chawal chana_chawal chawal_plate roti_plate nan naan tandoor tandoori kulcha paratha parathay
parathe puri puriyan halwa_puri channay chanay chole cholay lobia rajma sabzi_roti aloo_paratha omelette omelet
anda_paratha fry_egg thali deal deals midnight_deal kfc mcdonalds mcdonald mcd macdonalds burger_king hardees
subway dominos domino pizza_hut pizzahut kababjees savour savor student_biryani optp hot_n_spicy bundu_khan
cheezious cheezius ranchers howdy johnny_rockets nandos salt_n_pepper monal butt_karahi foodpanda food_panda
cheetay careem_food talabat eatout dine_out dawat treat party_khana hotel dhaaba takeaway take_away home_delivery
zinger_burger shami_burger anda_burger club_khana mess tiffin lunch_box dabba_khana catering daig deg degh
nihari_naan fish machli machhli prawns jhinga fried_fish finger_fish mandi arabic_mandi kabuli_pulao
pizza_max broadway_pizza california_pizza kaybees johnny_jugnu bbq_tonight kolachi haveli chargha lahori_chargha
biryani_centre karachi_biryani tikka_house nihari_house hotel_bill restaurant_bill
chapati chapatti phulka roti_wala kheer zarda sooji_halwa gajar_halwa`,
    weak: `khaya khaya_ dawat_ order_khana`,
  },
  {
    name: 'Groceries',
    kind: 'expense',
    icon: 'ShoppingCart',
    strong: `aata atta flour maida suji sooji besan cheeni chini sugar shakkar gur ghee ghi oil tel cooking_oil dalda
daal dal dalain daalain masoor moong mash chana_daal chane chana chawal chaawal rice basmati sella doodh milk
dahi yogurt yoghurt curd makhan butter cheese paneer cream malai anday anda ande eggs egg double_roti bread
bun buns rusk_packet sabzi vegetables veggies vegetable aloo alu potato potatoes pyaz piyaz pyaaz onion onions
tamatar tomato tomatoes lehsan garlic adrak ginger mirch hari_mirch mirchi dhaniya podina pudina gobi phool_gobi
band_gobi cabbage matar peas bhindi okra karela kaddu lauki tori baingan bengan shimla_mirch capsicum gajar carrot
mooli shaljam palak saag methi kheera cucumber salad lemon nimbu limo phal fruit fruits kela kele banana bananas seb
apple apples aam mango mangoes santra kinnu malta orange oranges angoor grapes anaar pomegranate tarbooz watermelon
kharbooza melon amrood guava papita papaya cheeku chikoo aaloo_bukhara khubani peach aru nashpati pear strawberry
khajoor khajoorain dates kishmish badam almonds akhrot walnut pista cashew kaju dry_fruit dryfruit meva gosht ghosht
meat qeema keema mince chicken murgi murghi broiler mutton beef bakra_gosht machli_bazar namak salt masala masalay
masale haldi turmeric lal_mirch zeera jeera garam_masala shan_masala national_masala ketchup sauce mayonnaise mayo
jam honey shehad cornflakes cereal oats daliya sevaiyan vermicelli macaroni spaghetti tea_pack tapal lipton
vital_tea tea_bags olpers nestle milkpak haleeb prema nurpur dawn_bread sooper bake_parlor rafhan knorr
ration raashan rashan rashan_ kariyana kiryana karyana grocery groceries sauda soda_sulf sauda_sulf
general_store mart imtiaz metro_store carrefour al_fatah alfatah chase_up chaseup naheed hyperstar springs
utility_store bazaar sabzi_mandi mandi_sauda doodh_wala doodhwala sabzi_wala sabziwala qasai qasaai butcher
sirka vinegar baking_powder custard jelly kheer_mix detergent surf surf_excel ariel bonus_surf brite tide sabun
soap shampoo toothpaste colgate tooth_brush tissue tissues toilet_paper dishwash lemon_max vim harpic phenyl
bartan_soap mineral_water water_bottle nestle_water aquafina
chai_patti tea_patti patti danedar tapal_danedar lipton_yellow_label supreme_tea vital everyday_milk tarang nesvita
milkpak dairy_omung adams nurpur anhaar habib_oil sufi_oil eva_oil meezan_oil canola soya_supreme kisan_ghee
shan_masala knorr_noodles kolson mitchells tang lu_biscuit peek_freans_ kns k_and_ns sabroso menu_chicken chakki_atta
sunridge fauji_cereal bake_parlor_ springs_store al_jadeed gourmet_store gourmet
dabal_roti gobhi indomie elaichi ajwain imli baisan kalonji saunf darchini laung kali_mirch arvi shakarkandi corn mushroom aalo_bukhara cherry aadu naashpati lychee leechi coconut nariyal chilgoza siri kaleji chanp chops fillet drumsticks bottle_water filter_water`,
    weak: `samaan saman sauda_ store bazar bazaar_ kitchen`,
  },
  {
    name: 'Home & Rent',
    kind: 'expense',
    icon: 'Home',
    strong: `kiraya rent house_rent ghar_kiraya flat_rent dukaan_kiraya shop_rent advance_rent security_deposit
plumber electrician mistri mistry carpenter tarkhan painter rang_rogan paint marammat repair_ghar
furniture sofa bed mattress gadda takiya pillow chadar bedsheet curtain parde parday carpet rug
fridge refrigerator ac air_conditioner fan pankha cooler heater geyser washing_machine iron istri microwave oven
blender juicer chulha stove ups inverter solar solar_panel battery_ups bulb bulbs tube_light led
maid masi maasi kaam_wali kaamwali naukrani mali gardener chowkidar guard watchman driver_salary dhobi laundry
cleaning safai jharu pocha pest_control spray mosquito machar_spray mortein kachra garbage sweeper jamadar
society_charges maintenance_charges maintenance service_charges lift tanki tanker water_tanker bartan utensils
crockery decor decoration lamp pot gamla plants paudhe tiles cement sariya bricks eent construction tameer
locks taala key_making chabi  shisha door darwaza window khirki grill
ac_service ac_repair iron_press generator tubelight wiring`,
    weak: `ghar house home flat makan makaan room kamra`,
  },
  {
    name: 'Bills & Utilities',
    kind: 'expense',
    icon: 'Zap',
    strong: `bijli electricity electric_bill bijli_bill light_bill wapda lesco kelectric k_electric ke_bill iesco mepco
fesco gepco pesco hesco sepco qesco tesco gas sui_gas gas_bill sngpl ssgc sngpl_bill ssgc_bill pani water_bill
wasa kwsb water_board sewerage cylinder gas_cylinder lpg lpg_cylinder property_tax tax taxes income_tax fbr
challan e_challan traffic_challan token_tax excise water_charges pti_bill utility utilities meter meter_reading
net_metering electricity_bill gas_ka_bill bijli_ka_bill pani_ka_bill cable cable_bill dish dth tv_bill
bank_charges atm_charges annual_fee card_fee insurance bima takaful jubilee efu state_life adamjee
committee kameti committee_kist bc_committee bc kist qist installment instalment emi loan_kist car_kist bike_kist lease
sui_northern sui_southern k_electric_bill kelectric_bill water_tanker_bill wasa_bill gas_meter
gas_refill cylinder_refill`,
    weak: `bill bills bil utility_ charges dues`,
  },
  {
    name: 'Transport',
    kind: 'expense',
    icon: 'Car',
    strong: `careem_bike careem_go careem_mini careem_business uber_go uber_mini uber_moto bykea_bike yango_bike indrive_bike rickshaw riksha rikshaw rickshah auto chingchi qingqi chingchee ching_chi taxi cab careem uber indrive
in_drive indriver yango bykea bykea_ride ride rides bus bas metro metro_bus orange_line green_line brt
peoples_bus daewoo faisal_movers skyways niazi bilal_travels coaster wagon van suzuki_van train rail railway
ticket_train toll motorway_toll toll_tax m2 m9 parking parchi_parking car_wash  service_car car_service
oil_change mobil_oil tyre tire tyres puncture panchar mechanic mistri_gari workshop spare_parts parts battery_car
bike_service gari_service gaari_service car_ki_service bike_repair motorcycle_repair car_repair repair_gari gari_repair gaari_repair registration
license licence driving_license fitness_certificate tracker flight air_ticket airline pia airblue serene
serene_air fly_jinnah airsial air_sial plane hawai_jahaz travel safar booking bus_ticket bus_ka_kiraya
fare kiraya_rickshaw rickshaw_kiraya chalan_gari cycle bicycle scooty
swvl indrive_ride careem_ride rickshaw_fare bus_fare train_ticket metro_card motorway`,
    weak: `transport travelling gari gaari car bike motorcycle motor_cycle service`,
  },
  {
    name: 'Fuel',
    kind: 'expense',
    icon: 'Fuel',
    strong: `petrol patrol petrool petroll pertol diesel deisel dizel disel cng c_n_g gas_station fuel tanki_full
full_tank pso shell total_parco  attock hascol go_petrol byco caltex octane hi_octane high_octane
super_petrol mobil_oil_
bike_petrol car_petrol`,
    weak: `pump petrol_pump`,
  },
  {
    name: 'Health & Meds',
    kind: 'expense',
    icon: 'HeartPulse',
    strong: `${MED_LAB} ${MED_MEDS} ${MED_DOCTOR} ${MED_HOSPITAL} hakeem hakim homeopathic homeo dawakhana
shaukat_khanum agha_khan aga_khan ankhon chashma glasses_eye spectacles lens contact_lens physio therapy bandage dettol
sanitizer mask thermometer bp_machine strips_test protein_powder_ elaj ilaaj ilaj`,
    weak: `health sehat bimari bemari bukhar fever`,
  },
  {
    name: 'Shopping',
    kind: 'expense',
    icon: 'ShoppingBag',
    strong: `shopping kapre kapray kapde kapde_ clothes dress suit suits joda jora shalwar qameez kameez kurta kurti
shirt shirts tshirt t_shirt pant pants jeans trouser jacket coat sweater hoodie dupatta chadar_shawl shawl
abaya burqa hijab scarf undergarments banyan socks moze jurab shoes shoe joote joota jootay jooti chappal chappals
sandal sandals sneakers slippers heels bag bags handbag purse wallet_ belt watch ghari_watch sunglasses
perfume itar attar khushbu deodorant body_spray makeup cosmetics lipstick nail_polish mehndi_cone jewellery
jewelry zewar sona gold chandi silver ring anguthi choori chooriyan bangles earrings jhumke necklace
daraz daraz_pk amazon aliexpress temu shein khaadi gul_ahmed sapphire alkaram nishat limelight bonanza
outfitters breakout jdot j_dot junaid_jamshed bata servis stylo ndure borjan hush_puppies ideas
electronics mobile_phone phone_khareeda laptop_khareeda headphones earphones airpods handsfree charger
cable_charger power_bank speaker tv led_tv television gadget gadgets watch_smart smartwatch toys_ gift_wrap
tailor darzi silai stitching dry_clean dryclean boutique mall dolmen packages_mall emporium lucky_one
centaurus giga_mall ocean_mall online_order online_shopping parcel`,
    weak: `khareeda kharida khareedi kharidi khareede kharide khareedari kharidari purchase`,
  },
  {
    name: 'Mobile & Net',
    kind: 'expense',
    icon: 'Smartphone',
    strong: `load easyload easy_load easypaisa_load recharge balance_load mobile_load card_load scratch_card package
packages bundle internet_package data_package call_package sms_package monthly_package weekly_package jazz
zong telenor ufone warid onic scom jazz_package zong_package telenor_package ufone_package internet net wifi
wi_fi broadband ptcl ptcl_bill nayatel stormfiber storm_fiber transworld wateen worldcall fiber fibre
evo charji mobilink sim sim_card netflix youtube_premium spotify amazon_prime prime_video shahid starzplay
tamasha disney chatgpt subscription subscriptions icloud google_one domain hosting mb gb internet_bill
mobile_bill phone_bill mobile_ka_bill postpaid prepaid 4g 3g 5g
jazz_load zong_load telenor_load ufone_load jazz_package zong_internet cybernet optix flash_fiber flashfiber
zong_4g jazz_4g internet_device evo_device
sim_load`,
    weak: `mobile phone`,
  },
  {
    name: 'Family & Kids',
    kind: 'expense',
    icon: 'Baby',
    strong: `pampers diapers diaper molfix huggies formula milk_powder nido cerelac lactogen toys toy khilona khilone kheloney jhoola stroller pocket_money jeb_kharch jeb_kharcha ghar_kharch ghar_ka_kharch household birthday salgira saalgirah`,
    weak: `bachay bachon bache bachche bachi bacha bachon_ke kids kid children child baby ammi abbu ami abu amma abba walida walid mama papa biwi wife begum shohar husband bhai bhaiya behan baji apa nani nana dadi dada khala khalu phuphi chacha chachi mamu mamoo sasural susral saas susar family ghar_wale gharwale rishtedar nephew niece bhanja bhanji bhatija bhatiji beti beta son daughter bahu damaad family_ ghar_walon`,
  },
  {
    name: 'Gifts & Charity',
    kind: 'expense',
    icon: 'Gift',
    strong: `zakat zakaat zakaath sadqa sadqah sadaqah sadaka sadqa_ khairat khairaat khairaath charity donation
donations chanda fitrana fitra fitrah fidya kaffara qurbani qurbaani bakra bakray gaye_qurbani hissa_qurbani
aqeeqa aqiqa aqeeqah nazar niaz niyaz langar masjid mosque madrasa madrassa imam imaam molvi maulvi
edhi saylani chhipa shaukat_khanum_donation akhuwat alkhidmat al_khidmat gift gifts tohfa tohfe tauhfa
present eidi eidee salami salaami shagun nyota neota lifafa lifaafa shaadi shadi wedding barat baraat walima
waleema mehndi mehendi mayun dholki nikah nikkah engagement mangni rasm rukhsati jahez jahaiz bhikari beggar
faqeer fakir ghareeb_ko help madad imdad committee_dena  quran_khwani milad mehfil
hadiya quran_khwani`,
    weak: ` dua`,
  },
  {
    name: 'Education',
    kind: 'expense',
    icon: 'BookOpen',
    strong: `school school_fees tuition tution tuition_fees academy coaching college university uni
admission admission_fees registration_fee exam exam_fees board_fees paper papers kitab kitaab kitabein kitaben
kitabain books book notebook copy copies kapi register stationery stationary pen pencil pens eraser sharpener
geometry bag_school school_bag uniform school_uniform van_fees school_van pick_and_drop course courses online_course
udemy coursera ielts toefl sat_exam mdcat ecat nts quran_teacher qari qari_sahab hifz madrasa_fees lms
library printing print photocopy fotocopy project assignment thesis beaconhouse city_school roots lgs
allied_school dar_e_arqam the_educators tutor teacher ustad ustani
aitchison froebels headstart bahria bahria_college fazaia aps army_public_school dps kips star_academy
superior_college punjab_college fast_university nust lums comsats iqra iba giki uet ned karachi_university
punjab_university aiou virtual_university semester semester_fees college_fees university_fees tuition_centre
quran_classes quran_teacher_fees`,
    weak: `education taleem parhai padhai study fees fee`,
  },
  {
    name: 'Fitness & Gym',
    kind: 'expense',
    icon: 'Dumbbell',
    strong: `gym jim gym_fees gymm fitness workout trainer personal_trainer yoga zumba swimming pool_fees club_fees
cricket_kit bat cricket football futsal badminton racket tennis squash padel sports_shoes  protein
whey supplements creatine dumbbells treadmill cycling_club karate taekwondo boxing mma martial_arts
massage salon parlour parlor beauty_parlour barber  naai haircut hair_cut baal shave facial spa
waxing threading`,
    weak: `exercise`,
  },
  {
    name: 'Other Expense',
    kind: 'expense',
    icon: 'Tag',
    strong: `misc miscellaneous fine jurmana penalty rishwat chai_pani bribe lost gum_gaye chori stolen 
courier tcs leopards mnp postage dak_khana stamp_paper affidavit notary wakeel lawyer vakeel court
cinema movie movies film ticket_movie concert event picnic outing ghoomna tour trip hotel_stay booking_hotel
game games pubg_uc uc free_fire_diamonds playstation xbox steam netflix_ cigarette cigarettes cigrette
sigrate gold_flake marlboro dunhill capstan vape shisha_ hookah naswar pet billi cat dog kutta pet_food
vet tobacco lottery prize_bond bond_khareeda
akhbar newspaper magazine
funeral janaza sigrat printout nadra nadra_fee passport passport_fee`,
    weak: `kharcha expense kuch other`,
  },
  // ---------------- income ----------------
  {
    name: 'Salary',
    kind: 'income',
    icon: 'Briefcase',
    strong: `salary salry selery sallery tankhwah tankhwa  payroll wages wage mahana monthly_salary job_salary naukri
office_salary advance_salary overtime `,
  },
  {
    name: 'Freelance',
    kind: 'income',
    icon: 'Laptop',
    strong: `freelance freelancing fiverr upwork payoneer client clients project_payment gig gigs contract
consultancy consulting commission_client remote_job wise_transfer toptal peopleperhour`,
  },
  {
    name: 'Business',
    kind: 'income',
    icon: 'TrendingUp',
    strong: `business karobar karobaar kaarobar dukaan dukan shop_sale sale sales sell becha bechi bech_diya
profit munafa nafa income_business order_payment customer gahak grahak rent_received kiraya_mila
dividend dividends shares_profit trading_profit`,
  },
  {
    name: 'Bonus',
    kind: 'income',
    icon: 'Award',
    strong: `bonus incentive reward inaam inam award prize increment arrears`,
  },
  {
    name: 'Other Income',
    kind: 'income',
    icon: 'Coins',
    strong: `income amdani aamdani kamai kamayi refund cashback cash_back return_money pocket_money_mila
gift_mila eidi_mili salami_mili pension wazifa scholarship stipend interest profit_bank munafa_bank
committee_mili bc_mili lottery_jeeti inheritance virasat`,
  },
];


// ---------------- well-known places (Karachi / Lahore / Islamabad) ----------------
// "Display|spoken spellings (comma)|built-in key|default category". Multi-word names are merged into one
// token in parse (prep) so "Do Darya" / "BBQ Tonight" survive the number and filler rules; the title keeps
// the display name exactly.
const PLACE_SRC = `Kolachi Do Darya|kolachi do darya|food.restaurant|Food & Dining
Kolachi|kolachi,kolachee|food.restaurant|Food & Dining
Do Darya|do darya,do dariya,doh darya|food.restaurant|Food & Dining
BBQ Tonight|bbq tonight,barbecue tonight,b b q tonight,bar b q tonight|food.restaurant|Food & Dining
Kababjees|kababjees,kababjis,kebabjees|food.restaurant|Food & Dining
Student Biryani|student biryani,student biriyani|food.restaurant|Food & Dining
Javed Nihari|javed nihari,jawed nihari|food.restaurant|Food & Dining
Waheed Kabab|waheed kabab,waheed kebab,waheed kabab house|food.restaurant|Food & Dining
Burns Road|burns road,burnes road,burns rod|food.restaurant|Food & Dining
Boat Basin|boat basin,boat basen|food.restaurant|Food & Dining
Port Grand|port grand|food.restaurant|Food & Dining
Café Flo|cafe flo,café flo|food.restaurant|Food & Dining
Xander's|xanders,xander|food.restaurant|Food & Dining
Okra|okra restaurant|food.restaurant|Food & Dining
Lal Qila|lal qila,lal qilla,laal qila|food.restaurant|Food & Dining
Usmania|usmania,usmania restaurant|food.restaurant|Food & Dining
Ghousia|ghousia,ghousia nihari|food.restaurant|Food & Dining
Savour Foods|savour foods,savor foods,savour,savor|food.restaurant|Food & Dining
Tooso|tooso|food.restaurant|Food & Dining
Jade Café|jade cafe,jade café|food.restaurant|Food & Dining
Tandoori|tandoori restaurant|food.restaurant|Food & Dining
Monal|monal,the monal|food.restaurant|Food & Dining
Butt Karahi|butt karahi,butt karhai|food.restaurant|Food & Dining
Haveli|haveli,haveli restaurant|food.restaurant|Food & Dining
Andaaz|andaaz,andaz restaurant|food.restaurant|Food & Dining
Salt'n Pepper|saltn pepper,salt n pepper,salt and pepper|food.restaurant|Food & Dining
Bundu Khan|bundu khan,bundoo khan|food.restaurant|Food & Dining
Gawalmandi|gawalmandi,gawal mandi,gwalmandi|food.restaurant|Food & Dining
MM Alam|mm alam,m m alam,mm alam road|food.restaurant|Food & Dining
Shinwari|shinwari,shinwari restaurant|food.restaurant|Food & Dining
Cheezious|cheezious,cheezius,cheesious|food.fastfood|Food & Dining
Broadway Pizza|broadway pizza,broadway|food.fastfood|Food & Dining
Ranchers|ranchers|food.fastfood|Food & Dining
Howdy|howdy|food.fastfood|Food & Dining
Hardee's|hardees,hardee|food.fastfood|Food & Dining
OPTP|optp,o p t p|food.fastfood|Food & Dining
Johnny & Jugnu|johnny and jugnu,johnny jugnu,johnny n jugnu|food.fastfood|Food & Dining
Pizza Hut|pizza hut,pizzahut|food.fastfood|Food & Dining
Domino's|dominos,domino|food.fastfood|Food & Dining
KFC|kfc,k f c|food.fastfood|Food & Dining
McDonald's|mcdonalds,mcdonald,mc donalds,mac donalds,mcd|food.fastfood|Food & Dining
Chaye Khana|chaye khana,chai khana,chaaye khana|tea.chai|Tea & Snacks
Dolmen Mall|dolmen mall,dolmen|shopping|Shopping
Ocean Mall|ocean mall|shopping|Shopping
Lucky One|lucky one,lucky one mall|shopping|Shopping
Emporium|emporium,emporium mall|shopping|Shopping
Packages Mall|packages mall|shopping|Shopping
Centaurus|centaurus,centaurus mall|shopping|Shopping
Giga Mall|giga mall|shopping|Shopping
Atrium|atrium,atrium mall|shopping|Shopping
Nueplex|nueplex,newplex|entertainment.movies|Other Expense
Cinepax|cinepax|entertainment.movies|Other Expense
Cinestar|cinestar|entertainment.movies|Other Expense
Sea View|sea view,seaview|entertainment.outing|Other Expense
Clifton Beach|clifton beach|entertainment.outing|Other Expense
Hawksbay|hawksbay,hawks bay,hawkes bay|entertainment.outing|Other Expense
Sindbad|sindbad|entertainment.outing|Other Expense
Aladdin Park|aladdin park,aladin park,aladdin|entertainment.outing|Other Expense
Melma|melma,meelma,mehlma,melmaa|entertainment.outing|Other Expense
Mela|mela,maila|entertainment.outing|Other Expense
Expo|expo,expo centre,expo center|entertainment.outing|Other Expense
Carnival|carnival|entertainment.outing|Other Expense
Shell|shell,shell pump|fuel.petrol|Fuel
PSO|pso,pso pump|fuel.petrol|Fuel
Total Parco|total parco,total pump,total petrol|fuel.petrol|Fuel
Attock|attock,attock pump,attock petrol|fuel.petrol|Fuel
Byco|byco|fuel.petrol|Fuel
Hascol|hascol|fuel.petrol|Fuel
Go Petrol|go petrol,go pump|fuel.petrol|Fuel
Indus Hospital|indus hospital|health.hospital|Health & Meds
Liaquat National|liaquat national,liaquat national hospital|health.hospital|Health & Meds
Ziauddin|ziauddin,ziauddin hospital,zia uddin|health.hospital|Health & Meds
South City|south city,south city hospital|health.hospital|Health & Meds
Patel Hospital|patel hospital|health.hospital|Health & Meds
Aga Khan Lab|aga khan lab,agha khan lab,aku lab,aga khan laboratory|health.lab|Health & Meds
Chughtai Lab|chughtai lab,chughtai laboratory|health.lab|Health & Meds
Dow Lab|dow lab,dow laboratory|health.lab|Health & Meds
Essa Lab|essa lab,essa laboratory|health.lab|Health & Meds
Agha Khan|agha khan hospital,aga khan hospital,agha khan,aga khan|health.hospital|Health & Meds
Imtiaz|imtiaz,imtiaz store,imtiaz super market|groceries|Groceries
Naheed|naheed,naheed supermarket|groceries|Groceries
Chase Up|chase up,chaseup|groceries|Groceries
Carrefour|carrefour,carefour|groceries|Groceries
Metro|metro store,metro cash and carry,metro mart|groceries|Groceries
Al-Fatah|al fatah,alfatah|groceries|Groceries
Springs|springs store,springs mart|groceries|Groceries
Bin Hashim|bin hashim,bin hashim pharmacy|groceries|Groceries
Ideal|ideal store,ideal mart|groceries|Groceries
Daraz|daraz|shopping.online|Shopping
Foodpanda|foodpanda,food panda|food.delivery|Food & Dining`;

export interface Place { token: string; display: string; key: string; cat: string }
let PLACES: Map<string, Place> | null = null; // token -> place
let PLACE_PHRASES: Map<number, Map<string, string>> | null = null; // length -> "a b c" -> token

function buildPlaces() {
  if (PLACES) return;
  PLACES = new Map();
  PLACE_PHRASES = new Map();
  for (const line of PLACE_SRC.split('\n')) {
    const [display, spell, key, cat] = line.split('|');
    const spellings = spell.split(',');
    const token = spellings[0].replace(/\s+/g, '_');
    PLACES.set(token, { token, display, key, cat });
    for (const sp of spellings) {
      const words = sp.split(' ');
      let m = PLACE_PHRASES.get(words.length);
      if (!m) PLACE_PHRASES.set(words.length, (m = new Map()));
      if (!m.has(sp)) m.set(sp, token);
    }
  }
}

/** Merge known place names in a token list: ["do","darya"] -> ["do_darya"]. Returns the start index map too. */
export function mergePlaces(tokens: string[]): { tokens: string[]; spans: Array<[number, number]> } {
  buildPlaces();
  const out: string[] = [];
  const spans: Array<[number, number]> = [];
  for (let i = 0; i < tokens.length; ) {
    let hit = '';
    let len = 0;
    for (let n = 5; n >= 1 && !hit; n--) {
      if (i + n > tokens.length) continue;
      const m = PLACE_PHRASES!.get(n);
      const tok = m?.get(tokens.slice(i, i + n).join(' '));
      if (tok) { hit = tok; len = n; }
    }
    if (hit && (len > 1 || hit !== tokens[i])) { out.push(hit); spans.push([i, i + len]); i += len; }
    else { out.push(tokens[i]); spans.push([i, i + 1]); i++; }
  }
  return { tokens: out, spans };
}

export function placeOf(token: string): Place | undefined {
  buildPlaces();
  return PLACES!.get(token);
}

/** Words that only appear inside a phrase and must not map alone. */
const PHRASE_ONLY = wordSet('k c n e a the and');

export interface LexEntry {
  cat: string; // default category name
  kind: CatKind;
  w: number; // weight
}

let EXACT: Map<string, LexEntry> | null = null;
let PHON: Map<string, LexEntry | null> | null = null;
let BY_LEN: Map<number, string[]> | null = null;
let ICONS: Map<string, string> | null = null;

function variants(term: string): string[] {
  const out = new Set<string>([term]);
  out.add(term.replace(/aa/g, 'a'));
  out.add(term.replace(/ee/g, 'i'));
  out.add(term.replace(/oo/g, 'u'));
  out.add(term.replace(/w/g, 'v'));
  if (/[^aeiou]a$/.test(term)) out.add(term + 'h');
  if (/ay$/.test(term)) out.add(term.replace(/ay$/, 'e'));
  if (/e$/.test(term)) out.add(term.replace(/e$/, 'ay'));
  if (!term.includes('_') && term.length > 3 && !/s$/.test(term)) out.add(term + 's');
  return [...out];
}

function build() {
  if (EXACT) return;
  EXACT = new Map();
  PHON = new Map();
  BY_LEN = new Map();
  ICONS = new Map();
  const extra: Array<[string, LexEntry]> = [];
  for (const g of GROUPS) {
    ICONS.set(g.name, g.icon);
    const add = (list: string | undefined, w: number) => {
      if (!list) return;
      for (const raw of list.split(/\s+/)) {
        const term = raw.replace(/_+$/, '');
        if (!term || PHRASE_ONLY.has(term)) continue;
        const e: LexEntry = { cat: g.name, kind: g.kind, w };
        if (!EXACT!.has(term)) EXACT!.set(term, e);
        for (const v of variants(term)) if (v !== term) extra.push([v, e]);
      }
    };
    add(g.strong, 2);
    add(g.weak, 1);
  }
  for (const [v, e] of extra) if (!EXACT.has(v)) EXACT.set(v, e);
  buildPlaces();
  for (const p of PLACES!.values()) {
    const g = GROUPS.find((x) => x.name === p.cat);
    EXACT.set(p.token, { cat: p.cat, kind: g?.kind ?? 'expense', w: 3 });
  }
  for (const [term, e] of EXACT) {
    if (term.includes('_')) continue;
    const k = phoneticKey(term);
    if (k.length < 2) continue;
    const prev = PHON.get(k);
    if (prev === undefined) PHON.set(k, e);
    else if (prev && (prev.cat !== e.cat)) PHON.set(k, null); // ambiguous key -> unusable
    if (term.length >= 4) {
      const arr = BY_LEN.get(term.length) ?? [];
      arr.push(term);
      BY_LEN.set(term.length, arr);
    }
  }
}

export function lexiconSize(): number {
  build();
  return EXACT!.size;
}

export function exactLookup(term: string): LexEntry | undefined {
  build();
  return EXACT!.get(term);
}

export function phoneticLookup(word: string): LexEntry | undefined {
  build();
  if (word.length < 4) return undefined;
  return PHON!.get(phoneticKey(word)) ?? undefined;
}

/** All lexicon terms with a given length (for fuzzy scan). */
export function termsOfLength(len: number): string[] {
  build();
  return BY_LEN!.get(len) ?? [];
}

export function defaultIcon(catName: string): string {
  build();
  return ICONS!.get(catName) ?? 'Tag';
}

/** Aliases used to find a user's category when the default name was renamed. */
export const CATEGORY_ALIASES: Record<string, string[]> = {
  'Food & Dining': ['food', 'dining', 'khana', 'restaurant', 'eating out'],
  'Tea & Snacks': ['tea', 'snacks', 'chai', 'snack', 'coffee'],
  Groceries: ['grocery', 'groceries', 'ration', 'rashan', 'kitchen'],
  'Home & Rent': ['home', 'rent', 'house', 'ghar', 'kiraya'],
  'Bills & Utilities': ['bills', 'bill', 'utilities', 'utility'],
  Transport: ['transport', 'travel', 'commute', 'ride'],
  Fuel: ['fuel', 'petrol'],
  'Health & Meds': ['health', 'medical', 'meds', 'medicine', 'dawai'],
  Shopping: ['shopping', 'clothes'],
  'Mobile & Net': ['mobile', 'internet', 'net', 'phone'],
  'Family & Kids': ['family', 'kids', 'children'],
  'Gifts & Charity': ['gifts', 'gift', 'charity', 'sadqa', 'zakat'],
  Education: ['education', 'school', 'study'],
  'Fitness & Gym': ['fitness', 'gym', 'sports'],
  'Other Expense': ['other expense', 'other', 'misc'],
  Salary: ['salary', 'tankhwah'],
  Freelance: ['freelance', 'freelancing'],
  Business: ['business', 'karobar'],
  Bonus: ['bonus'],
  'Other Income': ['other income', 'income'],
};

/** Fallback chain when the user's category list lacks the target. */
export const CATEGORY_FALLBACK: Record<string, string> = {
  'Tea & Snacks': 'Food & Dining',
  'Food & Dining': 'Other Expense',
  Groceries: 'Food & Dining',
  Fuel: 'Transport',
  Transport: 'Other Expense',
  'Home & Rent': 'Bills & Utilities',
  'Bills & Utilities': 'Other Expense',
  'Mobile & Net': 'Bills & Utilities',
  'Health & Meds': 'Other Expense',
  Shopping: 'Other Expense',
  'Family & Kids': 'Other Expense',
  'Gifts & Charity': 'Other Expense',
  Education: 'Other Expense',
  'Fitness & Gym': 'Other Expense',
  Salary: 'Other Income',
  Freelance: 'Other Income',
  Business: 'Other Income',
  Bonus: 'Other Income',
};

/** Proper casing for brands in titles. */
/** Title casing for a token: brand table, then place display names. */
export function properCase(w: string): string | undefined {
  return PROPER_CASE[w] ?? placeOf(w)?.display;
}

export const PROPER_CASE: Record<string, string> = {
  kfc: 'KFC', ptcl: 'PTCL', lesco: 'LESCO', iesco: 'IESCO', mepco: 'MEPCO', fesco: 'FESCO', gepco: 'GEPCO',
  pesco: 'PESCO', hesco: 'HESCO', sngpl: 'SNGPL', ssgc: 'SSGC', wapda: 'WAPDA', kelectric: 'K-Electric', wasa: 'WASA',
  pso: 'PSO', cng: 'CNG', lpg: 'LPG', pia: 'PIA', mcdonalds: "McDonald's", mcd: "McDonald's", uber: 'Uber',
  careem: 'Careem', indrive: 'inDrive', bykea: 'Bykea', foodpanda: 'Foodpanda', daraz: 'Daraz', jazz: 'Jazz',
  zong: 'Zong', telenor: 'Telenor', ufone: 'Ufone', netflix: 'Netflix', fiverr: 'Fiverr', upwork: 'Upwork',
  tcs: 'TCS', atm: 'ATM', ac: 'AC', ups: 'UPS', tv: 'TV', led: 'LED', bbq: 'BBQ', mri: 'MRI', bc: 'BC',
  nayatel: 'Nayatel', stormfiber: 'StormFiber', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', dominos: "Domino's",
  subway: 'Subway', imtiaz: 'Imtiaz', metro: 'Metro', ielts: 'IELTS', mdcat: 'MDCAT', fbr: 'FBR', efu: 'EFU',
  ksa: 'KSA', usd: 'USD', youtube: 'YouTube', spotify: 'Spotify', chatgpt: 'ChatGPT', pubg: 'PUBG', uc: 'UC', hbl: 'HBL', ubl: 'UBL', mcb: 'MCB', edhi: 'Edhi',
  saylani: 'Saylani', cbc: 'CBC', lft: 'LFT', rft: 'RFT', kft: 'KFT', tsh: 'TSH', ecg: 'ECG', ekg: 'EKG', pcr: 'PCR',
  esr: 'ESR', crp: 'CRP', hba1c: 'HbA1c', hbsag: 'HBsAg', hcv: 'HCV', hbv: 'HBV', ns1: 'NS1', opd: 'OPD', icu: 'ICU', xray: 'X-ray',
  idc: 'IDC', aku: 'AKU', akuh: 'AKUH', dvago: 'DVAGO', ors: 'ORS', ent: 'ENT', psa: 'PSA', ct: 'CT', covid: 'COVID', lums: 'LUMS',
  nust: 'NUST', comsats: 'COMSATS', iba: 'IBA', giki: 'GIKI', aiou: 'AIOU', aps: 'APS', dps: 'DPS', kips: 'KIPS', khaadi: 'Khaadi', bata: 'Bata', olpers: "Olper's", tapal: 'Tapal', lipton: 'Lipton', '4g': '4G',
};

// ---------------- built-in keys (DB v4 sub-categories) ----------------
// Word -> built-in category key (lib/default-categories.ts). Used only when the user HAS that key
// (old category lists without keys keep the name-based lexicon above). A sub key ("fuel.petrol") points the
// entry at its parent for scoring and then at the sub itself; a root key ("committee") just picks the root.
const KEY_TERMS: Record<string, string> = {
  'food.breakfast': 'breakfast nashta nashtah halwa_puri paratha parathay parathe anda_paratha omelette omelet',
  'food.lunch': 'lunch lunch_box tiffin',
  'food.dinner': 'dinner',
  'food.fastfood': `pizza_max broadway_pizza california_pizza kaybees burger burgers zinger zinger_burger pizza pizzas shawarma shwarma broast broasted kfc mcdonalds mcdonald mcd
macdonalds burger_king hardees subway dominos domino pizza_hut pizzahut fries french_fries nuggets cheezious optp fast_food`,
  'food.delivery': 'foodpanda food_panda cheetay careem_food home_delivery talabat',
  'food.restaurant': 'restaurant resturant restaurent hotel_khana dine_out eatout',
  'food.sweets': 'kheer zarda sooji_halwa gajar_halwa mithai mithaai gulab_jamun ras_malai rasmalai barfi laddu ladoo jalebi jalebiyan sweets',
  'tea.chai': 'gloria_jeans starbucks tim_hortons chaaye_khana chai_shai tea_shop coffee_shop chai tea doodh_patti doodhpatti kashmiri_chai pink_chai karak karak_chai dhaba_chai qehwa kahwa kehwa green_tea coffee cappuccino latte',
  'tea.samosa': 'samosa samose samosay samosey samoosa pakora pakore pakoray pakode pakoda bhajia',
  'tea.drinks': 'cold_drink colddrink coke pepsi sprite fanta 7up dew mountain_dew sting juice juices jus shake milkshake lassi sharbat',
  'tea.bakery': 'dunkin dunkin_donuts jalal_sons bakery biscuit biscuits rusk rusks cake pastry pastries patties puff croissant donut donuts muffin',
  'groceries.atta': 'aata atta flour maida chawal chaawal rice basmati sella',
  'groceries.milk': 'doodh milk dahi yogurt yoghurt olpers milkpak haleeb nurpur prema adams dairy_omung anhaar nestle_milk tarang',
  'groceries.sabzi': 'gobhi arvi shakarkandi corn mushroom sabzi sabzee subzi aloo pyaz piyaz tamatar tomato tomatoes',
  'groceries.fruits': 'aadu naashpati lychee leechi cherry coconut nariyal aalo_bukhara fruit fruits phal kela kele bananas apple seb aam mango',
  'groceries.meat': 'siri kaleji chanp chops fillet drumsticks gosht meat chicken murgi murghi mutton beef qeema keema',
  'groceries.kiryana': 'kiryana kiryana_store karyana kariyana general_store chai_patti tea_patti patti danedar tapal_danedar',
  'groceries.oil': 'ghee ghi oil tel cooking_oil dalda habib_oil sufi_oil eva_oil meezan_oil canola kisan_ghee',
  'home.rent': 'kiraya rent house_rent ghar_kiraya flat_rent',
  'home.repairs': 'plumber electrician mistri mistry carpenter tarkhan painter marammat',
  'home.furniture': 'furniture sofa bed mattress',
  'home.maid': 'maid masi maasi kaam_wali kaamwali naukrani',
  'home.cleaning': 'cleaning safai pest_control',
  'bills.electricity': `bijli electricity electric_bill bijli_bill light_bill wapda lesco kelectric k_electric ke_bill iesco mepco fesco
gepco pesco hesco sepco qesco bijli_ka_bill electricity_bill kelectric_bill k_electric_bill lesco_bill iesco_bill mepco_bill fesco_bill`,
  'bills.gas': 'gas sui_gas gas_bill sngpl ssgc gas_ka_bill sui_northern sui_southern sngpl_bill ssgc_bill',
  'bills.water': 'water_bill wasa kwsb pani_ka_bill water_board',
  'bills.internet': 'wifi wi_fi broadband nayatel stormfiber storm_fiber internet_bill cybernet optix flash_fiber flashfiber',
  'bills.landline': 'ptcl ptcl_bill landline',
  'bills.cable': 'cable cable_bill dish',
  'transport.rickshaw': 'rickshaw riksha rikshaw rickshah auto chingchi qingqi chingchee ching_chi taxi',
  'transport.ride': `careem uber indrive in_drive indriver yango bykea bykea_ride careem_bike careem_go careem_mini uber_go uber_mini
uber_moto bykea_bike yango_bike indrive_bike`,
  'transport.bus': 'bus bas metro metro_bus orange_line green_line brt daewoo coaster wagon',
  'transport.parking': 'parking toll toll_tax motorway_toll',
  'transport.service': 'car_service bike_service gari_service gaari_service oil_change tyre tire puncture panchar mechanic workshop',
  'fuel.petrol': 'bike_petrol car_petrol petrol patrol petrool petroll pertol super_petrol octane hi_octane high_octane',
  'fuel.diesel': 'diesel deisel dizel disel',
  'fuel.cng': 'cng c_n_g',
  'health.doctor': MED_DOCTOR,
  'health.medicines': MED_MEDS,
  'health.lab': MED_LAB,
  'health.hospital': MED_HOSPITAL,
  'health.hakeem': 'hakeem hakim homeopathic homeo dawakhana',
  'shopping.clothes': 'kapre kapray kapde clothes dress suit suits shalwar qameez kameez kurta kurti shirt shirts jeans jacket sweater dupatta',
  'shopping.shoes': 'shoes shoe joote joota jootay jooti chappal chappals sandal sandals sneakers slippers',
  'shopping.electronics': 'electronics headphones earphones airpods handsfree charger power_bank speaker led_tv television',
  'shopping.online': 'daraz daraz_pk amazon aliexpress temu shein online_order online_shopping',
  'shopping.cosmetics': 'makeup cosmetics lipstick perfume nail_polish',
  'mobile.load': 'sim_load load easyload easy_load recharge balance_load mobile_load card_load jazz_load zong_load telenor_load ufone_load',
  'mobile.packages': 'package packages bundle internet_package data_package call_package monthly_package weekly_package',
  'mobile.device': 'mobile_phone sim sim_card',
  'family.kids': 'toys toy khilona khilone',
  'family.pocket': 'pocket_money jeb_kharch jeb_kharcha',
  'family.baby': 'pampers diapers diaper molfix huggies formula cerelac lactogen nido',
  'family.parents': 'ammi abbu ami abu amma abba walida walid',
  'family.spouse': 'biwi wife begum shohar husband',
  'education.fees': 'school_fees admission admission_fees exam_fees van_fees semester semester_fees college_fees university_fees',
  'education.tuition': 'tuition tution tuition_fees academy coaching tutor',
  'education.books': 'kitab kitaab kitabein kitaben books book notebook copy copies stationery stationary pen pencil',
  'education.uniform': 'uniform school_uniform',
  'education.courses': 'course courses online_course udemy coursera ielts',
  'gifts.zakat': 'zakat zakaat zakaath',
  'gifts.sadqa': 'sadqa sadqah sadaqah sadaka khairat khairaat charity donation fitrana',
  'gifts.eidi': 'eidi eidee',
  'gifts.salami': 'salami salaami shagun nyota lifafa',
  'gifts.qurbani': 'qurbani qurbaani bakra',
  'gifts.masjid': 'masjid mosque chanda',
  'personal.barber': 'barber naai haircut hair_cut shave',
  'personal.salon': 'salon parlour parlor beauty_parlour facial spa waxing threading',
  'personal.toiletries': 'shampoo sabun soap toothpaste toiletries',
  'entertainment.movies': 'cinema movie movies film',
  'entertainment.games': 'game games pubg pubg_uc uc free_fire_diamonds playstation xbox steam',
  'entertainment.subscriptions': 'netflix youtube_premium spotify amazon_prime prime_video subscription subscriptions disney',
  'entertainment.outing': 'picnic outing ghoomna',
  'friends.hangout': 'hangout bethak gup_shup',
  'office.lunch': 'office_lunch',
  'office.travel': 'work_travel office_travel',
  'office.supplies': 'office_supplies',
  committee: 'committee kameti bc bc_committee committee_kist committee_dena',
  installments: 'kist qist installment instalment emi lease car_kist',
  'installments.bike': 'bike_kist bike_qist',
  'installments.mobile': 'mobile_kist mobile_qist',
  'installments.loan': 'loan_kist loan_emi',
  'travel.tickets': 'flight air_ticket airline pia airblue serene_air fly_jinnah airsial bus_ticket ticket_train train',
  'travel.hotel': 'hotel_stay booking_hotel',
  'travel.umrah': 'umrah umra hajj',
  'fitness.gym': 'gym jim gym_fees',
  'fitness.supplements': 'protein whey supplements creatine',
  'fitness.sports': 'cricket football futsal badminton tennis squash',
  parttime: 'part_time parttime',
  investment: 'dividend dividends shares_profit trading_profit profit_bank munafa_bank',
  rent_in: 'rent_received kiraya_mila',
  gifts_in: 'gift_mila tohfa_mila',
  'gifts_in.eidi': 'eidi_mili eidi eidee',
  'gifts_in.salami': 'salami_mili salami salaami',
  committee_payout: 'committee_mili bc_mili',
};

let KEY_MAP: Map<string, string[]> | null = null;
/** Built-in keys for a lexicon term ("petrol" -> ["fuel.petrol"]; "eidi" -> expense + income keys). */
export function keysForTerm(term: string): string[] | undefined {
  if (!KEY_MAP) {
    KEY_MAP = new Map();
    for (const [key, list] of Object.entries(KEY_TERMS)) {
      for (const t of list.split(/\s+/)) {
        if (!t) continue;
        const arr = KEY_MAP.get(t);
        if (!arr) KEY_MAP.set(t, [key]);
        else if (!arr.includes(key)) arr.push(key);
      }
    }
  }
  const place = placeOf(term);
  if (place) return [place.key];
  return KEY_MAP.get(term) ?? (term.length > 3 && term.endsWith('s') ? KEY_MAP.get(term.slice(0, -1)) : undefined);
}
