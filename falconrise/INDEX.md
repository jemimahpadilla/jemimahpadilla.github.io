# Falcon Rise Construction Website — Index

Multi-page static website built from the Figma file **"Falcon Rise Construction - Final"**.
Plain HTML, CSS and JavaScript. No build step or framework. Upload the whole folder to any web host.

- **Start page:** `index.html`
- **Design width:** 1440px desktop, responsive down to 390px mobile
- **Font:** Montserrat (400, 400 italic, 700), loaded from jsDelivr
- **Colours:** orange `#d55200`, accent `#fe7520`, charcoal `#2d2d2d`, white `#fefefe`

---

## 1. Pages

| File | Page | Sections |
|---|---|---|
| `index.html` | Home (from Figma) | Hero with certifications · Start Your Next Project and Get Free Quote form · About Us · Our Services slider (6 services) · Why Choose Us · Our Trusted Partners · Stats · What We're Building · Client testimonials slider · FAQ · Get Quote |
| `about.html` | About | Hero · Every Structure Tells a Story · Stats · Our Values · Meet the Team |
| `services.html` | Services | Hero · 4 service rows with checklists · Our Process (4 steps) · Ready to Start Building? |
| `projects.html` | Projects | Hero · Filterable project grid (All, Residential, Commercial, Industrial) · Have a Project in Mind? |
| `faq.html` | FAQ | Hero · Questions in 3 categories (expandable) · Still Have Questions? |
| `contact.html` | Contact | Hero · Start Your Next Project · Contact boxes · Opening hours · Map · Get Free Quote form |

All pages share the same header (logo, navigation, Get Quote button) and footer (newsletter, contact icons, navigation, socials).

## 2. Folder structure

```
/
├── index.html          Home
├── about.html          About
├── services.html       Services
├── projects.html       Projects
├── faq.html            FAQ
├── contact.html        Contact
├── INDEX.md            This file
├── css/
│   └── style.css       All styles, including responsive rules at the end
├── js/
│   └── main.js         Menu, sliders, FAQ, forms, stat counters, project filters
└── img/                All images (see section 3)
```

## 3. Images

### Brand and icons
| File | Used for |
|---|---|
| `logo.png` | Header and footer logo |
| `cert-sca.png`, `cert-nsb.png`, `cert-safesite.png` | Certification logos in the home hero |
| `partner-dreamspace.png`, `partner-bluesky.png`, `partner-reacon.png` | Our Trusted Partners logos |
| `ic-phone.png`, `ic-email.png`, `ic-messenger.png`, `ic-location.png` | Contact icons (Home, Contact, footer, map pin) |
| `svc-design.png`, `svc-residential.png`, `svc-commercial.png` | Service icons (from Figma) |
| `svc-renovation.svg`, `svc-industrial.svg`, `svc-management.svg` | Added service icons |
| `why-expertise.png`, `why-ontime.png`, `why-client.png`, `why-licensed.png`, `why-safety.png`, `why-innovative.png` | Why Choose Us and Our Values icons |

### Home page photos (from Figma)
| File | Section |
|---|---|
| `hero-photo.jpg` | Hero background |
| `hero-collage.png` | Hero slanted photo collage |
| `about-worker.jpg` | About Us card |
| `why-bg.jpg` | Why Choose Us background |
| `project-building.jpg` | What We're Building video poster |
| `building-timelapse.mp4` | What We're Building video (steel frame to finished building, 16s) |
| `client-1.png` to `client-4.png`, `client-5.jpg` to `client-8.jpg` | Testimonial photos (8 clients) |
| `getquote-workers.png` | Get Quote engineers cutout |
| `cta-bg.jpg` | Get Quote background |

### Inner page photos (AI-generated or supplied)
| File | Page and section |
|---|---|
| `bg-about.jpg`, `bg-services.jpg`, `bg-projects.jpg`, `bg-faq.jpg`, `bg-contact.jpg` | Hero backgrounds (black and white) |
| `about-team.jpg` | About: Every Structure Tells a Story |
| `team-1.jpg` to `team-4.jpg` | About: Meet the Team |
| `svc-surveyor.jpg` | Services: Ready to Start Building? |
| `proj-tower.jpg`, `proj-office.jpg`, `proj-homes1.jpg`, `proj-warehouse.jpg`, `proj-mill.jpg`, `proj-homes2.jpg` | Projects grid |
| `faq-client.png` | FAQ: Still Have Questions? (client and worker cutout) |
| `bg-tower.jpg`, `bg-office.jpg` | Black and white section backgrounds (FAQ, About team, Services, Projects) |

## 4. Interactive features (`js/main.js`)

- **Mobile menu:** hamburger button below 1100px wide
- **Sliders:** Our Services (one card per step) and testimonials, with arrows and dots
- **FAQ:** questions slide open and closed smoothly
- **Video:** play button starts the construction video and turns into a pause button
- **Forms:** quote and newsletter forms show a thank-you message. **They do not send data yet**
- **Stats:** numbers count up when scrolled into view
- **Projects filter:** shows projects by category

## 5. Before launch

- [ ] Connect the quote and newsletter forms to a form service or backend
- [ ] Replace sample content: team names and roles, project names, extra FAQ answers, opening hours
- [ ] Replace the drawn map on the Contact page with a real map embed if your host allows it
- [ ] Add the real social media links in the footer (currently `#`)
- [ ] Add Privacy Policy and Terms and Conditions pages (footer links are currently `#`)
- [ ] Confirm the phone number, email and address
- [ ] Add a favicon
