// Bảng màu FlashPOD Variant ID (Google Sheet VITE_FLASHPOD_SHEET_ID), chép ngày 30-11-2026.
// Gildan G5000 (tee) / G18000 (sweatshirt) / G18500 (hoodie), Comfort Colors C1717. Bảng màu đổi thì chép lại file này.
export interface ChartColor { name: string; code: string; hex: string }
// mặc định khi chưa có bảng màu đã lưu (tab PF_Colors); sửa trong app › Bảng màu
export const STYLE: Record<string, string> = {"Classic T-Shirt": "G5000", "Sweatshirt": "G18000", "Hoodie": "G18500", "Comfort color T-shirt": "C1717", "Comfort color Sweatshirt": "C1566", "Comfort color Hoodie": "C1567"}
export const CHART: Record<string, ChartColor[]> = {
 "Classic T-Shirt": [
  {
   "name": "Antique Cherry Red",
   "code": "ANTIQUECHERRYRED_GD",
   "hex": "#971B2F"
  },
  {
   "name": "Antique Irish Green",
   "code": "ANTIQUEIRISHGREEN_GD",
   "hex": "#00843D"
  },
  {
   "name": "Antique Jade Dome",
   "code": "ANTIQUEJADEDOME_GD",
   "hex": "#006269"
  },
  {
   "name": "Antique Orange",
   "code": "ANTIQUEORANGE_GD",
   "hex": "#B33D26"
  },
  {
   "name": "Aquatic",
   "code": "AQUATIC_GD",
   "hex": "#6DA29E"
  },
  {
   "name": "Ash Grey",
   "code": "ASHGREY_GD",
   "hex": "#C8C9C7"
  },
  {
   "name": "Azalea",
   "code": "AZALEA_GD",
   "hex": "#DD74A1"
  },
  {
   "name": "Berry",
   "code": "BERRY_GD",
   "hex": "#7F2952"
  },
  {
   "name": "Black",
   "code": "BLACK_GD",
   "hex": "#25282A"
  },
  {
   "name": "Brown Savana",
   "code": "BROWNSAVANA_GD",
   "hex": "#7A6855"
  },
  {
   "name": "Carolina Blue",
   "code": "CAROLINABLUE_GD",
   "hex": "#7BA4DB"
  },
  {
   "name": "Charcoal",
   "code": "CHARCOAL_GD",
   "hex": "#66676C"
  },
  {
   "name": "Cobalt",
   "code": "COBALT_GD",
   "hex": "#171C8F"
  },
  {
   "name": "Daisy",
   "code": "DAISY_GD",
   "hex": "#FED141"
  },
  {
   "name": "Dark Chocolate",
   "code": "DARKCHOCOLATE_GD",
   "hex": "#382F2D"
  },
  {
   "name": "Dark Heather",
   "code": "DARKHEATHER_GD",
   "hex": "#425563"
  },
  {
   "name": "Dusty Rose",
   "code": "DUSTYROSE_GD",
   "hex": "#E1BBB4"
  },
  {
   "name": "Electric Green",
   "code": "ELECTRICGREEN_GD",
   "hex": "#43B02A"
  },
  {
   "name": "Forest Green",
   "code": "FORESTGREEN_GD",
   "hex": "#273B33"
  },
  {
   "name": "Gold",
   "code": "GOLD_GD",
   "hex": "#EEAD1A"
  },
  {
   "name": "Heather Military Green",
   "code": "HEATHERMILITARYGREEN_GD",
   "hex": "#7E7F74"
  },
  {
   "name": "Heather Radiant Orchid",
   "code": "HEATHERRADIANTORCHID_GD",
   "hex": "#A15A95"
  },
  {
   "name": "Heliconia",
   "code": "HELICONIA_GD",
   "hex": "#DB3E79"
  },
  {
   "name": "Ice Grey",
   "code": "ICEGREY_GD",
   "hex": "#D7D2CB"
  },
  {
   "name": "Irish Green",
   "code": "IRISHGREEN_GD",
   "hex": "#00A74A"
  },
  {
   "name": "Kiwi",
   "code": "KIWI_GD",
   "hex": "#89A84F"
  },
  {
   "name": "Light Blue",
   "code": "LIGHTBLUE_GD",
   "hex": "#A4C8E1"
  },
  {
   "name": "Light Pink",
   "code": "LIGHTPINK_GD",
   "hex": "#E4C6D4"
  },
  {
   "name": "Lilac",
   "code": "LILAC_GD",
   "hex": "#563D82"
  },
  {
   "name": "Lime",
   "code": "LIME_GD",
   "hex": "#92BF55"
  },
  {
   "name": "Maroon",
   "code": "MAROON_GD",
   "hex": "#5B2B42"
  },
  {
   "name": "Military Green",
   "code": "MILITARYGREEN_GD",
   "hex": "#5E7461"
  },
  {
   "name": "Mint Green",
   "code": "MINTGREEN_GD",
   "hex": "#A0CFA8"
  },
  {
   "name": "Natural",
   "code": "NATURAL_GD",
   "hex": "#E7CEB5"
  },
  {
   "name": "Navy",
   "code": "NAVY_GD",
   "hex": "#263147"
  },
  {
   "name": "Neon Blue",
   "code": "NEONBLUE_GD",
   "hex": "#0C51A3"
  },
  {
   "name": "Off White",
   "code": "OFFWHITE_GD",
   "hex": "#F5ECD2"
  },
  {
   "name": "Orange",
   "code": "ORANGE_GD",
   "hex": "#F4633A"
  },
  {
   "name": "Purple",
   "code": "PURPLE_GD",
   "hex": "#47247E"
  },
  {
   "name": "Red",
   "code": "RED_GD",
   "hex": "#D50032"
  },
  {
   "name": "Royal Blue",
   "code": "ROYALBLUE_GD",
   "hex": "#224D8F"
  },
  {
   "name": "Safety Pink",
   "code": "SAFETYPINK_GD",
   "hex": "#E16F8F"
  },
  {
   "name": "Sand",
   "code": "SAND_GD",
   "hex": "#CABFAD"
  },
  {
   "name": "Sapphire",
   "code": "SAPPHIRE_GD",
   "hex": "#0077B5"
  },
  {
   "name": "Sky",
   "code": "SKY_GD",
   "hex": "#71C5E8"
  },
  {
   "name": "S Orange",
   "code": "SORANGE_GD",
   "hex": "#E5801C"
  },
  {
   "name": "Sport Grey",
   "code": "SPORTGREY_GD",
   "hex": "#97999B"
  },
  {
   "name": "Sunset",
   "code": "SUNSET_GD",
   "hex": "#DC6B2F"
  },
  {
   "name": "Tangerine",
   "code": "TANGERINE_GD",
   "hex": "#FF8A3D"
  },
  {
   "name": "Tennessee Orange",
   "code": "TENNESSEEORANGE_GD",
   "hex": "#FF8200"
  },
  {
   "name": "T Orange",
   "code": "TORANGE_GD",
   "hex": "#B65A30"
  },
  {
   "name": "Tropical Blue",
   "code": "TROPICALBLUE_GD",
   "hex": "#00859B"
  },
  {
   "name": "Turf Green",
   "code": "TURFGREEN_GD",
   "hex": "#007A3E"
  },
  {
   "name": "Tweed",
   "code": "TWEED_GD",
   "hex": "#4B4F54"
  },
  {
   "name": "Violet",
   "code": "VIOLET_GD",
   "hex": "#8094DD"
  },
  {
   "name": "White",
   "code": "WHITE_GD",
   "hex": "#FFFFFF"
  },
  {
   "name": "Yellow Haze",
   "code": "YELLOWHAZE_GD",
   "hex": "#F5E1A4"
  },
  {
   "name": "Indigo Blue",
   "code": "INDIGOBLUE_GD",
   "hex": "#486D87"
  },
  {
   "name": "Heather Navy",
   "code": "HEATHERNAVY_GD",
   "hex": "#2C3E50"
  },
  {
   "name": "Gravel",
   "code": "GRAVEL_GD",
   "hex": "#888B8D"
  },
  {
   "name": "Graphite Heather",
   "code": "GRAPHITEHEATHER_GD",
   "hex": "#707372"
  },
  {
   "name": "Garnet",
   "code": "GARNET_GD",
   "hex": "#7D2935"
  },
  {
   "name": "Cardinal Red",
   "code": "CARDINALRED_GD",
   "hex": "#C41E3A"
  }
 ],
 "Sweatshirt": [
  {
   "name": "Antique Cherry Red",
   "code": "ANTIQUECHERRYRED_GD",
   "hex": "#971B2F"
  },
  {
   "name": "Ash Grey",
   "code": "ASHGREY_GD",
   "hex": "#C8C9C7"
  },
  {
   "name": "Black",
   "code": "BLACK_GD",
   "hex": "#25282A"
  },
  {
   "name": "Cardinal Red",
   "code": "CARDINALRED_GD",
   "hex": "#8A1538"
  },
  {
   "name": "Carolina Blue",
   "code": "CAROLINABLUE_GD",
   "hex": "#7BA4DB"
  },
  {
   "name": "Charcoal",
   "code": "CHARCOAL_GD",
   "hex": "#66676C"
  },
  {
   "name": "Cherry Red",
   "code": "CHERRYRED_GD",
   "hex": "#AC2B37"
  },
  {
   "name": "Dark Chocolate",
   "code": "DARKCHOCOLATE_GD",
   "hex": "#382F2D"
  },
  {
   "name": "Dark Heather",
   "code": "DARKHEATHER_GD",
   "hex": "#425563"
  },
  {
   "name": "Forest Green",
   "code": "FORESTGREEN_GD",
   "hex": "#273B33"
  },
  {
   "name": "Gold",
   "code": "GOLD_GD",
   "hex": "#EEAD1A"
  },
  {
   "name": "Heather Dark Green",
   "code": "HEATHERDARKGREEN_GD",
   "hex": "#43695B"
  },
  {
   "name": "Heather Dark Maroon",
   "code": "HEATHERDARKMAROON_GD",
   "hex": "#651D32"
  },
  {
   "name": "Heather Dark Navy",
   "code": "HEATHERDARKNAVY_GD",
   "hex": "#595478"
  },
  {
   "name": "Heather Deep Royal",
   "code": "HEATHERDEEPROYAL_GD",
   "hex": "#1D4F91"
  },
  {
   "name": "Heather Scarlet Red",
   "code": "HEATHERSCARLETRED_GD",
   "hex": "#D66A72"
  },
  {
   "name": "Heliconia",
   "code": "HELICONIA_GD",
   "hex": "#DB3E79"
  },
  {
   "name": "Indigo Blue",
   "code": "INDIGOBLUE_GD",
   "hex": "#486D87"
  },
  {
   "name": "Irish Green",
   "code": "IRISHGREEN_GD",
   "hex": "#00A74A"
  },
  {
   "name": "Light Blue",
   "code": "LIGHTBLUE_GD",
   "hex": "#A4C8E1"
  },
  {
   "name": "Light Pink",
   "code": "LIGHTPINK_GD",
   "hex": "#E4C6D4"
  },
  {
   "name": "Maroon",
   "code": "MAROON_GD",
   "hex": "#5B2B42"
  },
  {
   "name": "Military Green",
   "code": "MILITARYGREEN_GD",
   "hex": "#5E7461"
  },
  {
   "name": "Navy",
   "code": "NAVY_GD",
   "hex": "#263147"
  },
  {
   "name": "Orange",
   "code": "ORANGE_GD",
   "hex": "#F4633A"
  },
  {
   "name": "Purple",
   "code": "PURPLE_GD",
   "hex": "#47247E"
  },
  {
   "name": "Red",
   "code": "RED_GD",
   "hex": "#D50032"
  },
  {
   "name": "Royal Blue",
   "code": "ROYALBLUE_GD",
   "hex": "#224D8F"
  },
  {
   "name": "Safety Pink",
   "code": "SAFETYPINK_GD",
   "hex": "#E16F8F"
  },
  {
   "name": "Sand",
   "code": "SAND_GD",
   "hex": "#CABFAD"
  },
  {
   "name": "Sapphire",
   "code": "SAPPHIRE_GD",
   "hex": "#0077B5"
  },
  {
   "name": "S Orange",
   "code": "SORANGE_GD",
   "hex": "#E5801C"
  },
  {
   "name": "Sport Grey",
   "code": "SPORTGREY_GD",
   "hex": "#97999B"
  },
  {
   "name": "White",
   "code": "WHITE_GD",
   "hex": "#FFFFFF"
  }
 ],
 "Hoodie": [
  {
   "name": "Antique Cherry Red",
   "code": "ANTIQUECHERRYRED_GD",
   "hex": "#971B2F"
  },
  {
   "name": "Ash Grey",
   "code": "ASHGREY_GD",
   "hex": "#C8C9C7"
  },
  {
   "name": "Azalea",
   "code": "AZALEA_GD",
   "hex": "#DD74A1"
  },
  {
   "name": "Black",
   "code": "BLACK_GD",
   "hex": "#25282A"
  },
  {
   "name": "Carolina Blue",
   "code": "CAROLINABLUE_GD",
   "hex": "#7BA4DB"
  },
  {
   "name": "Charcoal",
   "code": "CHARCOAL_GD",
   "hex": "#66676C"
  },
  {
   "name": "Dark Chocolate",
   "code": "DARKCHOCOLATE_GD",
   "hex": "#382F2D"
  },
  {
   "name": "Dark Heather",
   "code": "DARKHEATHER_GD",
   "hex": "#425563"
  },
  {
   "name": "Forest Green",
   "code": "FORESTGREEN_GD",
   "hex": "#273B33"
  },
  {
   "name": "Gold",
   "code": "GOLD_GD",
   "hex": "#EEAD1A"
  },
  {
   "name": "Heather Dark Green",
   "code": "HEATHERDARKGREEN_GD",
   "hex": "#43695B"
  },
  {
   "name": "Heather Dark Maroon",
   "code": "HEATHERDARKMAROON_GD",
   "hex": "#651D32"
  },
  {
   "name": "Heather Dark Navy",
   "code": "HEATHERDARKNAVY_GD",
   "hex": "#595478"
  },
  {
   "name": "Heather Deep Royal",
   "code": "HEATHERDEEPROYAL_GD",
   "hex": "#1D4F91"
  },
  {
   "name": "Heather Scarlet Red",
   "code": "HEATHERSCARLETRED_GD",
   "hex": "#D66A72"
  },
  {
   "name": "Irish Green",
   "code": "IRISHGREEN_GD",
   "hex": "#00A74A"
  },
  {
   "name": "Light Blue",
   "code": "LIGHTBLUE_GD",
   "hex": "#A4C8E1"
  },
  {
   "name": "Light Pink",
   "code": "LIGHTPINK_GD",
   "hex": "#E4C6D4"
  },
  {
   "name": "Maroon",
   "code": "MAROON_GD",
   "hex": "#5B2B42"
  },
  {
   "name": "Military Green",
   "code": "MILITARYGREEN_GD",
   "hex": "#5E7461"
  },
  {
   "name": "Mint Green",
   "code": "MINTGREEN_GD",
   "hex": "#A0CFA8"
  },
  {
   "name": "Navy",
   "code": "NAVY_GD",
   "hex": "#263147"
  },
  {
   "name": "Orange",
   "code": "ORANGE_GD",
   "hex": "#F4633A"
  },
  {
   "name": "Orchid",
   "code": "ORCHID_GD",
   "hex": "#C5B4E3"
  },
  {
   "name": "Purple",
   "code": "PURPLE_GD",
   "hex": "#47247E"
  },
  {
   "name": "Red",
   "code": "RED_GD",
   "hex": "#D50032"
  },
  {
   "name": "Royal",
   "code": "ROYAL_GD",
   "hex": "#224D8F"
  },
  {
   "name": "Safety Pink",
   "code": "SAFETYPINK_GD",
   "hex": "#E16F8F"
  },
  {
   "name": "Sand",
   "code": "SAND_GD",
   "hex": "#CABFAD"
  },
  {
   "name": "Sapphire",
   "code": "SAPPHIRE_GD",
   "hex": "#0077B5"
  },
  {
   "name": "S Orange",
   "code": "SORANGE_GD",
   "hex": "#E5801C"
  },
  {
   "name": "Sport Grey",
   "code": "SPORTGREY_GD",
   "hex": "#97999B"
  },
  {
   "name": "Violet",
   "code": "VIOLET_GD",
   "hex": "#8094DD"
  },
  {
   "name": "White",
   "code": "WHITE_GD",
   "hex": "#FFFFFF"
  }
 ],
 "Comfort color T-shirt": [
  {
   "name": "Banana",
   "code": "BANANA_CC",
   "hex": "#F1E6B2"
  },
  {
   "name": "Bay",
   "code": "BAY_CC",
   "hex": "#94A596"
  },
  {
   "name": "Black",
   "code": "BLACK_CC",
   "hex": "#25282A"
  },
  {
   "name": "Blossom",
   "code": "BLOSSOM_CC",
   "hex": "#F8BED6"
  },
  {
   "name": "Blue Jean",
   "code": "BLUEJEAN_CC",
   "hex": "#647692"
  },
  {
   "name": "Blue Spruce",
   "code": "BLUESPRUCE_CC",
   "hex": "#3E5D58"
  },
  {
   "name": "Brick",
   "code": "BRICK_CC",
   "hex": "#8A1538"
  },
  {
   "name": "Berry",
   "code": "BERRY_CC",
   "hex": "#7E4966"
  },
  {
   "name": "Bright Orange",
   "code": "BRIGHTORANGE_CC",
   "hex": "#FF8200"
  },
  {
   "name": "Burnt Orange",
   "code": "BURNTORANGE_CC",
   "hex": "#FF6900"
  },
  {
   "name": "Butter",
   "code": "BUTTER_CC",
   "hex": "#F5E1A4"
  },
  {
   "name": "Chalky Mint",
   "code": "CHALKYMINT_CC",
   "hex": "#5CB8B2"
  },
  {
   "name": "Chambray",
   "code": "CHAMBRAY_CC",
   "hex": "#BDD6E6"
  },
  {
   "name": "Crimson",
   "code": "CRIMSON_CC",
   "hex": "#A4123F"
  },
  {
   "name": "Crunchberry",
   "code": "CRUNCHBERRY_CC",
   "hex": "#EF4A81"
  },
  {
   "name": "Denim",
   "code": "DENIM_CC",
   "hex": "#425563"
  },
  {
   "name": "Espresso",
   "code": "ESPRESSO_CC",
   "hex": "#553C36"
  },
  {
   "name": "Flo Blue",
   "code": "FLOBLUE_CC",
   "hex": "#5576D1"
  },
  {
   "name": "Granite",
   "code": "GRANITE_CC",
   "hex": "#7C878E"
  },
  {
   "name": "Grape",
   "code": "GRAPE_CC",
   "hex": "#211551"
  },
  {
   "name": "Graphite",
   "code": "GRAPHITE_CC",
   "hex": "#1D252D"
  },
  {
   "name": "Grey",
   "code": "GREY_CC",
   "hex": "#716E6A"
  },
  {
   "name": "Island Reef",
   "code": "ISLANDREEF_CC",
   "hex": "#8FE2B0"
  },
  {
   "name": "Ivory",
   "code": "IVORY_CC",
   "hex": "#E7CEB5"
  },
  {
   "name": "Khaki",
   "code": "KHAKI_CC",
   "hex": "#A09074"
  },
  {
   "name": "Lagoon Blue",
   "code": "LAGOONBLUE_CC",
   "hex": "#05C3DE"
  },
  {
   "name": "Light Green",
   "code": "LIGHTGREEN_CC",
   "hex": "#5C7F71"
  },
  {
   "name": "Midnight",
   "code": "MIDNIGHT_CC",
   "hex": "#1B365D"
  },
  {
   "name": "Moss",
   "code": "MOSS_CC",
   "hex": "#22372B"
  },
  {
   "name": "Navy",
   "code": "NAVY_CC",
   "hex": "#0C2340"
  },
  {
   "name": "Neon Cantaloupe",
   "code": "NEONCANTALOUPE_CC",
   "hex": "#FFBBA4"
  },
  {
   "name": "Neon Lemon",
   "code": "NEONLEMON_CC",
   "hex": "#EFF4A4"
  },
  {
   "name": "Neon Pink",
   "code": "NEONPINK_CC",
   "hex": "#F04E98"
  },
  {
   "name": "Neon Red Orange",
   "code": "NEONREDORANGE_CC",
   "hex": "#FF585D"
  },
  {
   "name": "Neon Violet",
   "code": "NEONVIOLET_CC",
   "hex": "#BF9BDE"
  },
  {
   "name": "Orchid",
   "code": "ORCHID_CC",
   "hex": "#C7B2DE"
  },
  {
   "name": "Pepper",
   "code": "PEPPER_CC",
   "hex": "#4E4B48"
  },
  {
   "name": "Red",
   "code": "RED_CC",
   "hex": "#C8102E"
  },
  {
   "name": "Sage",
   "code": "SAGE_CC",
   "hex": "#3E4827"
  },
  {
   "name": "Sandstone",
   "code": "SANDSTONE_CC",
   "hex": "#A69F88"
  },
  {
   "name": "Sapphire",
   "code": "SAPPHIRE_CC",
   "hex": "#007DBA"
  },
  {
   "name": "Seafoam",
   "code": "SEAFOAM_CC",
   "hex": "#487A7B"
  },
  {
   "name": "Terracotta",
   "code": "TERRACOTTA_CC",
   "hex": "#E3775E"
  },
  {
   "name": "Topaz Blue",
   "code": "TOPAZBLUE_CC",
   "hex": "#006980"
  },
  {
   "name": "True Navy",
   "code": "TRUENAVY_CC",
   "hex": "#041E42"
  },
  {
   "name": "Vineyard",
   "code": "VINEYARD_CC",
   "hex": "#672146"
  },
  {
   "name": "Violet",
   "code": "VIOLET_CC",
   "hex": "#7474C1"
  },
  {
   "name": "Washed Denim",
   "code": "WASHEDDENIM_CC",
   "hex": "#6787B7"
  },
  {
   "name": "Watermelon",
   "code": "WATERMELON_CC",
   "hex": "#F4364C"
  },
  {
   "name": "White",
   "code": "WHITE_CC",
   "hex": "#FFFFFF"
  },
  {
   "name": "Wine",
   "code": "WINE_CC",
   "hex": "#51284F"
  },
  {
   "name": "Yam",
   "code": "YAM_CC",
   "hex": "#BE531C"
  },
  {
   "name": "Mustard",
   "code": "MUSTARD_CC",
   "hex": "#FFDB58"
  },
  {
   "name": "Melon",
   "code": "MELON_CC",
   "hex": "#FEBAAD"
  },
  {
   "name": "Ice Blue",
   "code": "ICEBLUE_CC",
   "hex": "#AFDBF5"
  },
  {
   "name": "Chili",
   "code": "CHILI_CC",
   "hex": "#B3392F"
  }
 ],
 "Comfort color Sweatshirt": [
  {
   "name": "Blue Jean",
   "code": "BLUEJEAN_CC",
   "hex": "#647692"
  },
  {
   "name": "Blue Spruce",
   "code": "BLUESPRUCE_CC",
   "hex": "#3E5D58"
  },
  {
   "name": "Butter",
   "code": "BUTTER_CC",
   "hex": "#F5E1A4"
  },
  {
   "name": "Chalky Mint",
   "code": "CHALKYMINT_CC",
   "hex": "#5CB8B2"
  },
  {
   "name": "Chambray",
   "code": "CHAMBRAY_CC",
   "hex": "#BDD6E6"
  },
  {
   "name": "Crimson",
   "code": "CRIMSON_CC",
   "hex": "#A4123F"
  },
  {
   "name": "Denim",
   "code": "DENIM_CC",
   "hex": "#425563"
  },
  {
   "name": "Flo Blue",
   "code": "FLOBLUE_CC",
   "hex": "#5576D1"
  },
  {
   "name": "Grey",
   "code": "GREY_CC",
   "hex": "#716E6A"
  },
  {
   "name": "Lagoon Blue",
   "code": "LAGOONBLUE_CC",
   "hex": "#05C3DE"
  },
  {
   "name": "Light Green",
   "code": "LIGHTGREEN_CC",
   "hex": "#5C7F71"
  },
  {
   "name": "Orchid",
   "code": "ORCHID_CC",
   "hex": "#C7B2DE"
  },
  {
   "name": "Pepper",
   "code": "PEPPER_CC",
   "hex": "#4E4B48"
  },
  {
   "name": "Seafoam",
   "code": "SEAFOAM_CC",
   "hex": "#487A7B"
  },
  {
   "name": "Terracotta",
   "code": "TERRACOTTA_CC",
   "hex": "#E3775E"
  },
  {
   "name": "Topaz Blue",
   "code": "TOPAZBLUE_CC",
   "hex": "#006980"
  },
  {
   "name": "True Navy",
   "code": "TRUENAVY_CC",
   "hex": "#041E42"
  },
  {
   "name": "Violet",
   "code": "VIOLET_CC",
   "hex": "#7474C1"
  },
  {
   "name": "Watermelon",
   "code": "WATERMELON_CC",
   "hex": "#F4364C"
  },
  {
   "name": "White",
   "code": "WHITE_CC",
   "hex": "#FFFFFF"
  }
 ],
 "Comfort color Hoodie": [
  {
   "name": "Blue Jean",
   "code": "BLUEJEAN_CC",
   "hex": "#647692"
  },
  {
   "name": "Blue Spruce",
   "code": "BLUESPRUCE_CC",
   "hex": "#3E5D58"
  },
  {
   "name": "Crimson",
   "code": "CRIMSON_CC",
   "hex": "#A4123F"
  },
  {
   "name": "Denim",
   "code": "DENIM_CC",
   "hex": "#425563"
  },
  {
   "name": "Flo Blue",
   "code": "FLOBLUE_CC",
   "hex": "#5576D1"
  },
  {
   "name": "Grey",
   "code": "GREY_CC",
   "hex": "#716E6A"
  },
  {
   "name": "Light Green",
   "code": "LIGHTGREEN_CC",
   "hex": "#5C7F71"
  },
  {
   "name": "Pepper",
   "code": "PEPPER_CC",
   "hex": "#4E4B48"
  },
  {
   "name": "Seafoam",
   "code": "SEAFOAM_CC",
   "hex": "#487A7B"
  },
  {
   "name": "True Navy",
   "code": "TRUENAVY_CC",
   "hex": "#041E42"
  },
  {
   "name": "White",
   "code": "WHITE_CC",
   "hex": "#FFFFFF"
  }
 ]
}
// từ dùng để tách mã màu FlashPOD thành tên đọc được (HEATHERDARKGREEN → Heather Dark Green)
export const COLOR_WORDS: string[] = ["CRUNCHBERRY", "CANTALOUPE", "TERRACOTTA", "WATERMELON", "CHOCOLATE", "HELICONIA", "TANGERINE", "TENNESSEE", "SANDSTONE", "CAROLINA", "CHARCOAL", "ELECTRIC", "MILITARY", "SAPPHIRE", "TROPICAL", "GRAPHITE", "CARDINAL", "CHAMBRAY", "ESPRESSO", "MIDNIGHT", "VINEYARD", "ANTIQUE", "AQUATIC", "HEATHER", "RADIANT", "NATURAL", "SCARLET", "BLOSSOM", "CRIMSON", "GRANITE", "SEAFOAM", "MUSTARD", "CHERRY", "ORANGE", "AZALEA", "SAVANA", "COBALT", "FOREST", "ORCHID", "MAROON", "PURPLE", "SAFETY", "SUNSET", "VIOLET", "YELLOW", "INDIGO", "GRAVEL", "GARNET", "BANANA", "SPRUCE", "BRIGHT", "BUTTER", "CHALKY", "ISLAND", "LAGOON", "PEPPER", "WASHED", "IRISH", "GREEN", "BERRY", "BLACK", "BROWN", "DAISY", "DUSTY", "LIGHT", "LILAC", "WHITE", "ROYAL", "SPORT", "TWEED", "BRICK", "BURNT", "DENIM", "GRAPE", "IVORY", "KHAKI", "LEMON", "TOPAZ", "MELON", "CHILI", "JADE", "DOME", "GREY", "BLUE", "DARK", "ROSE", "GOLD", "KIWI", "PINK", "LIME", "MINT", "NAVY", "NEON", "SAND", "TURF", "HAZE", "DEEP", "JEAN", "REEF", "MOSS", "SAGE", "TRUE", "WINE", "RED", "ASH", "ICE", "OFF", "SKY", "BAY", "FLO", "YAM"]
export const COLOR_SPECIAL: Record<string, string> = {"SORANGE": "S Orange", "TORANGE": "T Orange", "OFFWHITE": "Off White", "NEONREDORANGE": "Neon Red Orange"}
