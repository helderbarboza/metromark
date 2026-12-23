import type { Settings } from '$lib/config'
import type { ThemeName } from '$lib/themes'
import type { TileSize } from '$lib/types'

export interface DemoTileSpec {
  title: string
  url: string
  size: TileSize
  colorIndex: number
}

export interface DemoFolderSpec {
  title: string
  size: TileSize
  colorIndex: number
  children: readonly DemoNodeSpec[]
  group?: boolean
}

export type DemoNodeSpec = DemoTileSpec | DemoFolderSpec

export interface DemoProfileSpec {
  id: string
  label: string
  mode: 'light' | 'dark'
  theme: ThemeName
  background: Settings['background']
  bar: readonly DemoNodeSpec[]
  other: readonly DemoNodeSpec[]
  mobile?: readonly DemoNodeSpec[]
}

function tile(title: string, url: string, size: TileSize, colorIndex: number): DemoTileSpec {
  return { title, url, size, colorIndex }
}

function folder(title: string, size: TileSize, colorIndex: number, children: readonly DemoNodeSpec[], group = false): DemoFolderSpec {
  return {
    title,
    size,
    colorIndex,
    children,
    ...(group
      ? { group: true }
      : {}),
  }
}

export const DEMO_PROFILE_SPECS = [
  {
    id: 'daily-work',
    label: 'daily-work-launchpad',
    theme: 'github',
    mode: 'light',
    background: { type: 'shader', shaderId: 'flow', opacity: 0.4 },
    bar: [
      tile('Inbox', 'https://mail.google.com/', 'large', 0),
      tile('Team Chat', 'https://slack.com/', 'wide', 1),
      tile('Calendar', 'https://calendar.google.com/', 'wide', 2),
      tile('Today’s Tasks', 'https://todoist.com/', 'wide', 3),
      tile('Issue Tracker', 'https://linear.app/', 'wide', 4),
      tile('Design Files', 'https://figma.com/', 'wide', 5),
      tile('Code Reviews', 'https://github.com/', 'wide', 6),
      tile('Whiteboard', 'https://miro.com/', 'wide', 7),
      folder('Team Docs', 'medium', 0, [
        tile('Google Docs', 'https://docs.google.com/', 'medium', 1),
        tile('Google Sheets', 'https://sheets.google.com/', 'medium', 2),
        tile('Google Slides', 'https://slides.google.com/', 'medium', 3),
        tile('Google Forms', 'https://forms.google.com/', 'medium', 4),
      ]),
      tile('Shared Drive', 'https://drive.google.com/', 'medium', 5),
      tile('Project Board', 'https://trello.com/', 'medium', 6),
      folder('Notes', 'medium', 7, [
        tile('Notion', 'https://notion.so/', 'medium', 0),
        tile('Obsidian', 'https://obsidian.md/', 'medium', 1),
        tile('Joplin', 'https://joplinapp.org/', 'medium', 2),
        tile('Excalidraw', 'https://excalidraw.com/', 'medium', 3),
      ]),
      folder('Meetings', 'medium', 4, [
        tile('Video Calls', 'https://meet.google.com/', 'wide', 5),
        tile('Scheduling', 'https://calendly.com/', 'wide', 6),
        tile('Meeting Notes', 'https://otter.ai/', 'wide', 7),
        tile('Recordings', 'https://loom.com/', 'wide', 0),
      ], true),
      tile('CI Status', 'https://circleci.com/', 'small', 1),
      tile('Sprint Backlog', 'https://www.atlassian.com/software/jira', 'small', 2),
      tile('Focus Timer', 'https://pomofocus.io/', 'small', 3),
      tile('Expenses', 'https://expensify.com/', 'small', 4),
      tile('Payroll', 'https://gusto.com/', 'small', 5),
    ],
    other: [
      folder('Team Reference', 'medium', 6, [
        tile('Company Wiki', 'https://confluence.atlassian.com/', 'wide', 7),
        tile('Policy Library', 'https://www.microsoft.com/en-us/microsoft-365/sharepoint/collaboration', 'wide', 0),
        tile('Design System', 'https://storybook.js.org/', 'medium', 1),
        tile('Brand Assets', 'https://www.canva.com/', 'medium', 2),
        tile('Team Handbook', 'https://about.gitlab.com/handbook/', 'medium', 3),
        tile('Org Chart', 'https://workday.com/', 'medium', 4),
      ], true),
      folder('Admin', 'medium', 5, [
        tile('Time Off', 'https://www.bamboohr.com/', 'small', 6),
        tile('Travel Booking', 'https://www.concur.com/', 'small', 7),
        tile('Receipts', 'https://www.ramp.com/', 'small', 0),
        tile('Invoices', 'https://www.freshbooks.com/', 'small', 1),
        tile('Support Inbox', 'https://www.zendesk.com/', 'small', 2),
      ]),
    ],
  },
  {
    id: 'multi-project',
    label: 'multi-project-workspace',
    theme: 'tokyo-night-moon',
    mode: 'dark',
    background: { type: 'shader', shaderId: 'aurora', opacity: 0.6 },
    bar: [
      tile('Roadmap', 'https://linear.app/', 'wide', 3),
      tile('Team Calendar', 'https://calendar.google.com/', 'medium', 4),
      folder('Harbor Studio', 'wide', 5, [
        folder('Design', 'medium', 6, [
          tile('Homepage Mockups', 'https://figma.com/', 'wide', 7),
          tile('Mobile Mockups', 'https://sketch.com/', 'wide', 0),
          tile('Round Two Feedback', 'https://miro.com/', 'medium', 1),
          tile('Color Palette', 'https://coolors.co/', 'medium', 2),
          tile('Usability Findings', 'https://maze.co/', 'medium', 3),
          tile('Review Recording', 'https://vimeo.com/', 'wide', 4),
        ]),
        tile('Website Brief', 'https://basecamp.com/', 'medium', 5),
        tile('Content Inventory', 'https://airtable.com/', 'medium', 6),
        tile('Launch Checklist', 'https://clickup.com/', 'medium', 7),
      ], true),
      folder('Handoff', 'medium', 0, [
        tile('Zeplin', 'https://zeplin.io/', 'medium', 1),
        tile('Loom', 'https://loom.com/', 'medium', 2),
        tile('Abstract', 'https://www.abstract.com/', 'medium', 3),
        tile('Miro', 'https://miro.com/', 'medium', 4),
      ]),
      folder('Standup', 'medium', 5, [
        tile('Whereby', 'https://whereby.com/', 'medium', 6),
        tile('Around', 'https://around.co/', 'medium', 7),
        tile('Gather', 'https://gather.town/', 'medium', 0),
        tile('Fireflies', 'https://fireflies.ai/', 'medium', 1),
      ]),
      tile('Time Tracking', 'https://clockify.me/', 'medium', 2),
      tile('Client Feedback', 'https://usersnap.com/', 'medium', 3),
      tile('Sprint Notes', 'https://coda.io/', 'wide', 4),
      tile('Analytics', 'https://plausible.io/', 'medium', 5),
      tile('Retro Notes', 'https://easyretro.io/', 'medium', 6),
      folder('Orchard Market', 'wide', 7, [
        folder('Design', 'wide', 0, [
          tile('Checkout Mockups', 'https://adobe.com/', 'wide', 1),
          tile('Checkout Flow Map', 'https://whimsical.com/', 'medium', 2),
          tile('Type Samples', 'https://fonts.google.com/', 'wide', 3),
          tile('Prototype Feedback', 'https://loom.com/', 'medium', 4),
          tile('Interview Notes', 'https://dovetail.com/', 'wide', 5),
          tile('Survey Results', 'https://typeform.com/', 'medium', 6),
        ]),
        tile('Checkout Brief', 'https://asana.com/', 'wide', 7),
        tile('Milestone Plan', 'https://smartsheet.com/', 'wide', 0),
        tile('Stakeholder Signoff', 'https://docusign.com/', 'wide', 1),
      ]),
    ],
    other: [
      folder('Studio Resources', 'medium', 2, [
        tile('Brand Guidelines', 'https://notion.so/', 'wide', 3),
        tile('Presentation Templates', 'https://canva.com/', 'medium', 4),
        tile('Stock Photography', 'https://unsplash.com/', 'medium', 5),
        tile('Icon Library', 'https://lucide.dev/', 'medium', 6),
      ]),
      folder('Client Archive', 'small', 7, [
        tile('Contract Archive', 'https://dropbox.com/', 'wide', 0),
        tile('Invoice History', 'https://stripe.com/', 'medium', 1),
        tile('Old Campaigns', 'https://mailchimp.com/', 'medium', 2),
      ]),
    ],
  },
  {
    id: 'research',
    label: 'research-library',
    theme: 'solarized-dark',
    mode: 'dark',
    background: { type: 'shader', shaderId: 'flow', opacity: 0.5 },
    bar: [
      tile('Scholar Search', 'https://scholar.google.com/', 'large', 6),
      tile('arXiv Preprints', 'https://arxiv.org/', 'wide', 7),
      tile('Semantic Scholar', 'https://www.semanticscholar.org/', 'wide', 0),
      tile('NASA Earthdata', 'https://earthdata.nasa.gov/', 'wide', 1),
      tile('Our World in Data', 'https://ourworldindata.org/', 'wide', 2),
      tile('PubMed', 'https://pubmed.ncbi.nlm.nih.gov/', 'medium', 3),
      tile('Urban Heat and Street Trees', 'https://www.nature.com/', 'medium', 4),
      tile('Urban Heat Island Mapping', 'https://www.epa.gov/heatislands', 'medium', 5),
      tile('Data.gov', 'https://data.gov/', 'medium', 6),
      folder('Climate Reports', 'medium', 7, [
        tile('IPCC', 'https://www.ipcc.ch/', 'medium', 0),
        tile('IEA', 'https://www.iea.org/', 'medium', 1),
        tile('WMO', 'https://wmo.int/', 'medium', 2),
        tile('UNEP', 'https://www.unep.org/', 'medium', 3),
      ]),
      tile('JSTOR', 'https://www.jstor.org/', 'small', 4),
      tile('Science', 'https://www.science.org/', 'small', 5),
      tile('PNAS', 'https://www.pnas.org/', 'small', 6),
      tile('PLOS', 'https://plos.org/', 'small', 7),
      tile('NOAA Climate Data', 'https://www.ncei.noaa.gov/', 'small', 0),
      tile('Copernicus Climate', 'https://climate.copernicus.eu/', 'small', 1),
      folder('Libraries', 'small', 2, [
        tile('WorldCat', 'https://search.worldcat.org/', 'small', 3),
        tile('Internet Archive', 'https://archive.org/', 'small', 4),
        tile('Library of Congress', 'https://www.loc.gov/', 'small', 5),
      ]),
      tile('OpenStreetMap', 'https://www.openstreetmap.org/', 'small', 6),
      folder('Reading List', 'wide', 7, [
        tile('Zotero Library', 'https://www.zotero.org/', 'wide', 0),
        tile('Thesis Draft', 'https://www.overleaf.com/', 'wide', 1),
        tile('Connected Papers', 'https://www.connectedpapers.com/', 'wide', 2),
        tile('Citation Maps', 'https://www.litmaps.com/', 'wide', 3),
      ], true),
    ],
    other: [
      folder('Papers', 'medium', 4, [
        tile('Urban Heat and Cool Roofs', 'https://www.pnas.org/', 'wide', 5),
        tile('Urban Heat Exposure by Neighborhood', 'https://plos.org/', 'wide', 6),
        tile('Mapping Urban Heat After Sunset', 'https://www.sciencedirect.com/', 'medium', 7),
        tile('Urban Heat After Dark: Review', 'https://www.springer.com/', 'medium', 0),
        tile('Roadside Air Quality', 'https://pubmed.ncbi.nlm.nih.gov/', 'medium', 1),
        tile('Traffic Noise Mapping', 'https://www.who.int/', 'medium', 2),
      ], true),
      folder('Datasets', 'medium', 3, [
        tile('Urban Heat Sensor Readings', 'https://data.gov/', 'large', 4),
        tile('Urban Heat Satellite Layers', 'https://earthdata.nasa.gov/', 'medium', 5),
        folder('Climate Archives', 'medium', 6, [
          tile('Urban Heat Station Archive', 'https://www.ncei.noaa.gov/', 'medium', 7),
          tile('Open Land Cover Maps', 'https://www.mrlc.gov/', 'medium', 0),
        ]),
        tile('Street Tree Inventory', 'https://www.nyc.gov/', 'medium', 1),
        tile('City Park Boundaries', 'https://www.openstreetmap.org/', 'medium', 2),
      ], true),
    ],
  },
  {
    id: 'travel',
    label: 'travel-planner',
    theme: 'solarized-light',
    mode: 'light',
    background: {
      type: 'image',
      url: 'https://images.unsplash.com/photo-1697748525265-7431cba075b6?auto=format&fit=crop&w=1920&q=80',
      fit: 'cover',
      opacity: 0.45,
    },
    bar: [
      tile('Lisbon Itinerary', 'https://www.visitlisboa.com/', 'large', 1),
      folder('Getting Around', 'wide', 2, [
        tile('Metro Map', 'https://www.metrolisboa.pt/', 'wide', 3),
        tile('Trams & Buses', 'https://www.carris.pt/', 'wide', 4),
        tile('Train Times', 'https://www.cp.pt/', 'medium', 5),
        tile('Regional Buses', 'https://www.rede-expressos.pt/', 'medium', 6),
        tile('Airport Bus', 'https://www.aerobus.pt/', 'medium', 7),
        tile('Ferry Times', 'https://www.ttsl.pt/', 'medium', 0),
      ], true),
      tile('Offline Maps', 'https://organicmaps.app/', 'wide', 1),
      folder('Stay', 'medium', 2, [
        tile('Booking', 'https://www.booking.com/', 'medium', 3),
        tile('Airbnb', 'https://www.airbnb.com/', 'medium', 4),
        tile('Hostelworld', 'https://www.hostelworld.com/', 'medium', 5),
        tile('Expedia', 'https://www.expedia.com/', 'medium', 6),
      ]),
      tile('Food Market', 'https://www.timeoutmarket.com/', 'medium', 7),
      tile('Restaurants', 'https://www.tripadvisor.com/', 'medium', 0),
      folder('Food', 'medium', 1, [
        tile('TheFork', 'https://www.thefork.com/', 'medium', 2),
        tile('Time Out Market', 'https://www.timeoutmarket.com/', 'medium', 3),
        tile('Michelin Guide', 'https://guide.michelin.com/', 'medium', 4),
        tile('Eater', 'https://www.eater.com/', 'medium', 5),
      ]),
      tile('Flight Deals', 'https://www.skyscanner.net/', 'medium', 6),
      tile('Apartment Shortlist', 'https://www.airbnb.com/', 'small', 7),
      tile('Hostel Backup', 'https://www.hostelworld.com/', 'small', 0),
      tile('Pastéis de Belém', 'https://www.pasteisdebelem.pt/', 'small', 1),
      tile('Museu de Lisboa', 'https://www.museudelisboa.pt/', 'small', 2),
      tile('Gulbenkian', 'https://gulbenkian.pt/', 'small', 3),
      tile('MAAT', 'https://www.maat.pt/', 'small', 4),
      tile('São Jorge Castle', 'https://castelodesaojorge.pt/', 'small', 5),
      tile('Weather', 'https://www.ipma.pt/', 'small', 6),
      tile('Sunset Times', 'https://www.timeanddate.com/sun/portugal/lisbon', 'small', 7),
      tile('Sintra Tickets', 'https://www.tiqets.com/', 'small', 0),
      tile('Currency', 'https://www.xe.com/', 'small', 1),
    ],
    other: [
      folder('Day Trips', 'medium', 2, [
        tile('Sintra Palaces', 'https://www.parquesdesintra.pt/', 'wide', 3),
        tile('Cascais Coast', 'https://www.cascais.pt/', 'medium', 4),
        tile('Coastal Walks', 'https://www.alltrails.com/', 'medium', 5),
        tile('Bike Routes', 'https://www.komoot.com/', 'medium', 6),
        tile('Surf Forecast', 'https://www.windy.com/', 'medium', 7),
        tile('Óbidos Day Trip', 'https://www.cm-obidos.pt/', 'medium', 0),
        tile('Wine Tasting', 'https://www.winesofportugal.com/', 'medium', 1),
      ], true),
      folder('Trip Notes', 'medium', 2, [
        tile('Lisbon Guide', 'https://www.lonelyplanet.com/', 'wide', 3),
        tile('Portugal Guide', 'https://www.ricksteves.com/', 'wide', 4),
        tile('Hidden Corners', 'https://www.atlasobscura.com/', 'medium', 5),
        tile('Lisbon Forum', 'https://www.reddit.com/r/lisbon/', 'medium', 6),
        tile('Michelin Guide', 'https://guide.michelin.com/', 'medium', 7),
        tile('Food Stories', 'https://www.eater.com/', 'medium', 0),
        tile('Language Basics', 'https://www.duolingo.com/', 'medium', 1),
      ]),
    ],
  },
  {
    id: 'cooking',
    label: 'cooking-reference-shelf',
    theme: 'catppuccin-latte',
    mode: 'light',
    background: {
      type: 'image',
      url: 'https://images.unsplash.com/photo-1466637574441-749b8f19452f?auto=format&fit=crop&w=1920&q=80',
      fit: 'cover',
      opacity: 0.45,
    },
    bar: [
      tile('Weekly Meal Plan', 'https://www.mealime.com/', 'large', 4),
      tile('Grocery List', 'https://www.anylist.com/', 'wide', 5),
      folder('Weeknight Dinners', 'wide', 6, [
        tile('Sheet-Pan Salmon', 'https://www.allrecipes.com/', 'wide', 7),
        tile('Miso Salmon', 'https://www.justonecookbook.com/', 'medium', 0),
        tile('Lemon Chicken Tray Bake', 'https://www.recipetineats.com/', 'medium', 1),
        tile('Crispy Bean Tostadas', 'https://www.loveandlemons.com/', 'wide', 2),
        tile('Black Bean Tacos', 'https://www.budgetbytes.com/', 'medium', 3),
        tile('Roasted Cauliflower Tacos', 'https://minimalistbaker.com/', 'medium', 4),
      ], true),
      folder('Recipe Box', 'medium', 5, [
        tile('Paprika', 'https://www.paprikaapp.com/', 'medium', 6),
        tile('AnyList', 'https://www.anylist.com/', 'medium', 7),
        tile('Mela', 'https://mela.recipes/', 'medium', 0),
        tile('Whisk', 'https://www.whisk.com/', 'medium', 1),
      ]),
      folder('Substitutions', 'medium', 2, [
        tile('The Spruce Eats', 'https://www.thespruceeats.com/', 'medium', 3),
        tile('King Arthur', 'https://www.kingarthurbaking.com/', 'medium', 4),
        tile('The Kitchn', 'https://www.thekitchn.com/', 'medium', 5),
        tile('Serious Eats', 'https://www.seriouseats.com/', 'medium', 6),
      ]),
      tile('Seasonal Produce', 'https://www.seasonalfoodguide.org/', 'medium', 7),
      tile('Farmers Markets', 'https://www.localharvest.org/', 'small', 0),
      tile('Pantry Staples', 'https://www.thekitchn.com/', 'medium', 1),
      tile('Meal Prep Ideas', 'https://www.eatingwell.com/', 'small', 2),
      tile('Wine Pairing', 'https://winefolly.com/', 'small', 3),
      tile('Leftover Storage', 'https://www.stilltasty.com/', 'medium', 4),
      tile('Technique Library', 'https://www.seriouseats.com/', 'wide', 5),
      tile('Recipe Magazine', 'https://www.bonappetit.com/', 'medium', 6),
      tile('Everyday Recipes', 'https://www.bbcgoodfood.com/', 'small', 7),
      tile('Vegetarian Kitchen', 'https://cookieandkate.com/', 'small', 0),
      tile('Weekend Projects', 'https://www.epicurious.com/', 'medium', 1),
      tile('Community Recipes', 'https://food52.com/', 'small', 2),
    ],
    other: [
      folder('Baking', 'wide', 3, [
        tile('No-Knead Focaccia', 'https://www.kingarthurbaking.com/', 'wide', 4),
        tile('Sourdough Starter', 'https://www.theperfectloaf.com/', 'wide', 5),
        tile('Overnight Pizza Dough', 'https://www.seriouseats.com/', 'medium', 6),
        tile('Blueberry Muffins', 'https://sallysbakingaddiction.com/', 'medium', 7),
        tile('Banana Bread', 'https://smittenkitchen.com/', 'medium', 0),
        tile('Lemon Poppy Seed Loaf', 'https://joythebaker.com/', 'medium', 1),
      ], true),
      folder('Kitchen Reference', 'medium', 2, [
        tile('Ingredient Weights', 'https://www.baking-sense.com/', 'wide', 3),
        tile('Nutrition Database', 'https://fdc.nal.usda.gov/', 'medium', 4),
        tile('Food Storage Guide', 'https://www.foodsafety.gov/', 'wide', 5),
        tile('Cast Iron Care', 'https://www.lodgecastiron.com/', 'medium', 6),
        tile('Oven Temperatures', 'https://www.deliaonline.com/', 'medium', 7),
        tile('Knife Skills', 'https://www.seriouseats.com/', 'medium', 0),
      ]),
    ],
  },
  {
    id: 'gamer',
    label: 'gaming-launchpad',
    theme: 'vice',
    mode: 'dark',
    background: {
      type: 'image',
      url: 'https://images.unsplash.com/photo-1538481199705-c710c4e965fc?auto=format&fit=crop&w=1920&q=80',
      fit: 'cover',
      opacity: 0.6,
    },
    bar: [
      folder('Game Stores', 'large', 7, [
        tile('Steam', 'https://store.steampowered.com/', 'medium', 0),
        tile('Epic Games Store', 'https://store.epicgames.com/', 'medium', 1),
        tile('GOG', 'https://www.gog.com/', 'medium', 2),
        tile('itch.io', 'https://itch.io/', 'medium', 3),
        tile('Humble Bundle', 'https://www.humblebundle.com/', 'medium', 4),
        tile('PlayStation Store', 'https://store.playstation.com/', 'medium', 5),
        tile('Xbox Store', 'https://www.xbox.com/', 'medium', 6),
        tile('Nintendo eShop', 'https://www.nintendo.com/us/store/', 'medium', 7),
      ], true),
      tile('Game Deals', 'https://isthereanydeal.com/', 'wide', 0),
      folder('Backlog', 'medium', 1, [
        tile('Backloggd', 'https://backloggd.com/', 'medium', 2),
        tile('RAWG', 'https://rawg.io/', 'medium', 3),
        tile('Completionist', 'https://completionist.me/', 'medium', 4),
        tile('GG', 'https://ggapp.io/', 'medium', 5),
      ]),
      tile('How Long to Beat', 'https://howlongtobeat.com/', 'small', 6),
      tile('PCGamingWiki', 'https://www.pcgamingwiki.com/', 'small', 7),
      tile('ProtonDB', 'https://www.protondb.com/', 'small', 0),
      tile('Twitch', 'https://www.twitch.tv/', 'wide', 1),
      tile('YouTube', 'https://www.youtube.com/', 'small', 2),
      folder('Community', 'medium', 3, [
        tile('Discord', 'https://discord.com/', 'medium', 4),
        tile('Steam Community', 'https://steamcommunity.com/', 'medium', 5),
        tile('ResetEra', 'https://www.resetera.com/', 'medium', 6),
        tile('Discord Servers', 'https://disboard.org/', 'medium', 7),
      ]),
      tile('r/gaming', 'https://www.reddit.com/r/gaming/', 'medium', 0),
      tile('Speedrun', 'https://www.speedrun.com/', 'small', 1),
      tile('OpenCritic', 'https://opencritic.com/', 'small', 2),
      tile('Metacritic', 'https://www.metacritic.com/', 'small', 3),
      tile('IGN', 'https://www.ign.com/', 'medium', 4),
      tile('PC Gamer', 'https://www.pcgamer.com/', 'medium', 5),
      tile('Rock Paper Shotgun', 'https://www.rockpapershotgun.com/', 'medium', 6),
      tile('SteamDB', 'https://steamdb.info/', 'small', 7),
    ],
    other: [
      folder('Launchers', 'wide', 0, [
        tile('Battle.net', 'https://www.blizzard.com/', 'medium', 1),
        tile('Riot Client', 'https://www.riotgames.com/', 'medium', 2),
        tile('Ubisoft Connect', 'https://www.ubisoft.com/', 'medium', 3),
        tile('EA app', 'https://www.ea.com/', 'medium', 4),
        tile('Rockstar Launcher', 'https://www.rockstargames.com/', 'medium', 5),
        tile('GeForce NOW', 'https://www.nvidia.com/en-us/geforce-now/', 'medium', 6),
        tile('Xbox Cloud Gaming', 'https://www.xbox.com/play', 'medium', 7),
        tile('Amazon Games', 'https://gaming.amazon.com/', 'medium', 0),
      ], true),
      folder('Wikis & Guides', 'medium', 1, [
        tile('Fandom', 'https://www.fandom.com/', 'medium', 2),
        tile('Fextralife', 'https://fextralife.com/', 'medium', 3),
        tile('GameFAQs', 'https://gamefaqs.gamespot.com/', 'wide', 4),
        tile('Map Genie', 'https://mapgenie.io/', 'medium', 5),
        tile('Prima Games', 'https://www.primagames.com/', 'medium', 6),
        tile('Zelda Dungeon', 'https://www.zeldadungeon.net/', 'medium', 7),
      ]),
      folder('Mods & Tools', 'wide', 0, [
        tile('Nexus Mods', 'https://www.nexusmods.com/', 'wide', 1),
        tile('CurseForge', 'https://www.curseforge.com/', 'medium', 2),
        tile('Mod DB', 'https://www.moddb.com/', 'medium', 3),
        tile('Thunderstore', 'https://thunderstore.io/', 'medium', 4),
        tile('Steam Workshop', 'https://steamcommunity.com/workshop/', 'wide', 5),
        tile('Vortex Mod Manager', 'https://www.nexusmods.com/about/vortex/', 'medium', 6),
      ]),
    ],
  },
  {
    id: 'athlete',
    label: 'athlete-training-hub',
    theme: 'ayu-mirage',
    mode: 'dark',
    background: {
      type: 'image',
      url: 'https://images.unsplash.com/photo-1594882645126-14020914d58d?auto=format&fit=crop&w=1920&q=80',
      fit: 'cover',
      opacity: 0.55,
    },
    bar: [
      tile('Training Log', 'https://www.strava.com/', 'large', 2),
      tile('Garmin Connect', 'https://connect.garmin.com/', 'wide', 3),
      tile('TrainingPeaks', 'https://www.trainingpeaks.com/', 'wide', 4),
      folder('Training Plans', 'wide', 5, [
        tile('Marathon Plan', 'https://www.runna.com/', 'wide', 6),
        tile('5K Base Plan', 'https://www.halhigdon.com/', 'wide', 7),
        tile('Pace Calculator', 'https://www.mcmillanrunning.com/', 'medium', 0),
        tile('Heart Rate Zones', 'https://www.polar.com/', 'medium', 1),
        tile('Warm-Up Drills', 'https://www.runnersworld.com/', 'medium', 2),
        tile('Strength Routine', 'https://www.squatuniversity.com/', 'medium', 3),
      ], true),
      tile('Route Planner', 'https://www.komoot.com/', 'wide', 4),
      tile('Trail Finder', 'https://www.alltrails.com/', 'medium', 5),
      tile('Race Calendar', 'https://www.worldmarathonmajors.com/', 'wide', 6),
      tile('Race Results', 'https://www.athlinks.com/', 'medium', 7),
      tile('Race Signup', 'https://runsignup.com/', 'small', 0),
      folder('Weather', 'medium', 1, [
        tile('Windy', 'https://www.windy.com/', 'medium', 2),
        tile('Weather Service', 'https://www.weather.gov/', 'medium', 3),
        tile('Rain Radar', 'https://www.rainviewer.com/', 'medium', 4),
        tile('Air Quality', 'https://www.iqair.com/', 'medium', 5),
      ]),
      tile('Hydration', 'https://www.maurten.com/', 'small', 6),
      tile('Fuel Log', 'https://www.myfitnesspal.com/', 'small', 7),
      tile('Indoor Ride', 'https://www.zwift.com/', 'wide', 0),
      tile('Strength Class', 'https://www.onepeloton.com/', 'small', 1),
      tile('Mobility', 'https://www.gowod.com/', 'medium', 2),
      tile('Sleep', 'https://ouraring.com/', 'small', 3),
      tile('Recovery', 'https://www.whoop.com/', 'medium', 4),
      tile('Parkrun', 'https://www.parkrun.com/', 'small', 5),
      folder('Community', 'medium', 6, [
        tile('Meetup', 'https://www.meetup.com/', 'medium', 7),
        tile('Strava Clubs', 'https://www.strava.com/clubs', 'medium', 0),
        tile('Reddit Running', 'https://www.reddit.com/r/running/', 'medium', 1),
        tile('Running Clubs', 'https://www.rrca.org/', 'medium', 2),
      ]),
    ],
    other: [
      folder('Race Day', 'wide', 3, [
        tile('Boston Marathon', 'https://www.baa.org/', 'wide', 4),
        tile('Berlin Marathon', 'https://www.bmw-berlin-marathon.com/', 'wide', 5),
        tile('Chicago Marathon', 'https://www.chicagomarathon.com/', 'medium', 6),
        tile('NYC Marathon', 'https://www.nyrr.org/', 'medium', 7),
        tile('UTMB Trail Races', 'https://utmb.world/', 'medium', 0),
        tile('Ironman Races', 'https://www.ironman.com/', 'medium', 1),
      ], true),
      folder('Recovery', 'medium', 2, [
        tile('Sleep Basics', 'https://www.sleepfoundation.org/', 'wide', 3),
        tile('Injury Library', 'https://www.physio-pedia.com/', 'wide', 4),
        tile('Supplement Evidence', 'https://examine.com/', 'medium', 5),
        tile('Cold Exposure', 'https://www.hubermanlab.com/', 'medium', 6),
        tile('Yoga Sessions', 'https://www.downdogapp.com/', 'medium', 7),
        tile('Stretching Guide', 'https://health.clevelandclinic.org/', 'medium', 0),
      ]),
    ],
  },
] as const satisfies readonly DemoProfileSpec[]
