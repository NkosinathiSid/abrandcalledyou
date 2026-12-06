# A Brand Called YOU! — website

Website for **A Brand Called YOU!**, a retail and bespoke menswear brand from Pretoria
(Sunnypark Mall, Pretoria Design Factory and Khoroni Hotel, Thohoyandou).

Designed and built by **Hack IT Solutions**.

**Live site:** https://nkosinathisid.github.io/abrandcalledyou/

---

## What's on the site

- **Opening slideshow** with the brand's campaign photos
- **Shop**: product grid with category tabs and search, a quick view for each item,
  sizes from S to XXL plus *Made to measure*, and a bag that sends the order to the
  store on WhatsApp
- **3D view**: every product can be rotated in 3D on a shop mannequin, wearing its own fabric
- **Lookbook**: 20 real client looks, filterable, with a full-screen swipe viewer
- **Style finder**: three questions (occasion, mood, fit) that match the visitor to real
  looks and let them book a fitting on WhatsApp
- **Bespoke & services**, the **"type your name" label**, **stores** with directions, and contact details

There is no server or database. Orders and bookings open a WhatsApp chat with the store,
with the visitor's choices already typed in.

## How it's built

Plain **HTML, CSS and JavaScript**. There is no framework and no build step, so the files in this
repo are exactly what the browser loads. The 3D view uses the free
[three.js](https://threejs.org/) library, which loads only when someone opens a 3D view.

```
index.html          the page content, section by section
css/style.css       all styling, in the same order as the page
js/common.js        shared helpers, header, drawers, opening slideshow
js/shop.js          PRODUCT LIST, category tabs, quick view, bag, name label
js/lookbook.js      LOOKBOOK PHOTO LIST, gallery viewer, style finder
js/effects.js       scroll reveals, custom cursor, card tilt
js/viewer3d.js      the 3D garment viewer
img/                photos (p = products, g = lookbook), logo, fabric textures
```

## Common changes

| To change… | Edit… |
|---|---|
| Add or edit a product | the `PRODUCTS` list at the top of `js/shop.js` (add its photos to `img/`) |
| How a product looks in 3D | its entry in `GARMENTS` at the top of `js/viewer3d.js` |
| Add a lookbook photo | the `LOOKS` list at the top of `js/lookbook.js` (add the photo as `img/g<number>.jpg`) |
| WhatsApp number | `WHATSAPP_NUMBER` at the top of `js/common.js` |
| Store details, text, sections | `index.html` |
| Colours | the variables under `:root` at the top of `css/style.css` (e.g. `--gold`) |

After saving a change on GitHub, the live site updates within a minute or two.

## Running it on your own computer

Open the folder in VS Code and use the *Live Server* extension, or run this in the folder:

```
python -m http.server 8000
```

then visit http://localhost:8000.

## Photos

Photography © A Brand Called YOU! (from [@abrandcalledyou](https://www.instagram.com/abrandcalledyou/)).
