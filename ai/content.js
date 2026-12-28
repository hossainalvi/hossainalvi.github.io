/* Everything the AI is allowed to say about Hossain, taken from hossainalvi.github.io.
   The AI picks from these lists. It never writes a new claim. */
const SITE = 'https://hossainalvi.github.io/projects/';
const PROJECTS = [
  { id: 'rewards', title: 'Everyday Rewards Loyalty Dashboard', tools: 'Power BI, DAX, Power Query', page: 'woolworths-everyday-rewards.html', img: 'rewards',
    short: 'Why only 2.48% of loyalty points get redeemed, across 10,000 members.', tags: 'power bi dax loyalty customer insight retail marketing crm member data business reporting dashboard analyst',
    proof: ['Built a three-page Power BI report with 21 DAX measures and drill-through pages.', 'Found that 58.5% of members never redeemed a point, and recommended who to target first.', 'Modelled 10,000 members and 105,508 transactions in Power Query and Power BI.', 'Rebuilt the Power BI report as a live web dashboard with the same numbers.'] },
  { id: 'commbank', title: 'CommBank Complaints Dashboard', tools: 'HTML, JavaScript, Chart.js', page: 'commbank-complaints-dashboard.html', img: 'commbank',
    short: 'Which bank complaints run late and which get disputed.', tags: 'bank banking finance complaints risk compliance customer service operations business data dashboard analyst process',
    proof: ['Showed that fee complaints are answered on time least often: 85.7% against 94.4% overall.', 'Found that postal complaints are disputed most, at 30.3%.', 'Built an interactive dashboard of 467 complaints with filters and clickable charts.'] },
  { id: 'kmart', title: 'Kmart Sales Dashboard', tools: 'Python, JavaScript, D3', page: 'kmart-sales-dashboard.html', img: 'kmart',
    short: '4,505 retail sales by state, category, manager and channel.', tags: 'retail sales python data dashboard analyst reporting merchandising category web developer cleaning',
    proof: ['Cleaned an Excel export with Python and built a dashboard from 4,505 sales.', 'Found that 832 large sales bring 74.5% of revenue.', 'Built an interactive map and slicers that update every chart together.'] },
  { id: 'webmkt', title: 'Web Marketing Dashboard', tools: 'Power BI', page: 'web-marketing-dashboard.html', img: 'webmkt',
    short: '418,062 website sessions, and why mobile visitors need attention.', tags: 'power bi marketing digital web analytics seo channel data dashboard reporting analyst insight',
    proof: ['Found that mobile visitors bounce more than desktop visitors: 27.9% against 19.1%.', 'Built a one-page Power BI dashboard with KPIs, a trend and a channel slicer.', 'Caught a misleading page load average: 99.1% of rows had no load time.'] },
  { id: 'target', title: 'Target Sales Dashboard', tools: 'JavaScript, Chart.js', page: 'target-sales-dashboard.html', img: 'target',
    short: 'Store sales against pick up and delivery, across 4,505 sales.', tags: 'retail sales ecommerce delivery data dashboard reporting analyst supply',
    proof: ['Compared store sales with pick up and delivery, which brings 30% of sales.', 'Found that the number of sales decides the totals, because the average sale is close to $410 almost everywhere.'] },
  { id: 'cochlear', title: 'Cochlear Limited Stock Valuation', tools: 'Excel', page: 'cochlear-stock-valuation.html', img: 'cochlear',
    short: 'A free-cash-flow based dividend discount model for ASX: COH.', tags: 'finance financial excel valuation investment accounting business analyst modelling equity',
    proof: ['Forecast free cash flow and valued an ASX company in Excel.', 'Explained why the model’s result is extremely sensitive to its assumptions.'] },
  { id: 'youtube', title: 'YouTube Trending Videos Clustering', tools: 'KNIME, K-means', page: 'youtube-trending-clustering.html', img: 'youtube',
    short: 'K-means clustering of 16,200 trending-video observations.', tags: 'machine learning data scientist science clustering segmentation knime insight social media model ml ai',
    proof: ['Grouped 16,200 trending-video observations into four engagement clusters with K-means.', 'Prepared and normalised the data in a KNIME workflow.'] },
  { id: 'netflix', title: 'Netflix Content Analysis', tools: 'Tableau', page: 'netflix-content-analysis.html', img: 'netflix',
    short: '200 Netflix titles by country, genre rating and release year.', tags: 'tableau visualisation visualization storytelling media content insight dashboard analyst bi',
    proof: ['Built a four-chart Tableau dashboard of 200 titles.', 'Showed that more titles doesn’t mean better ratings: Canada and the UK rate above the USA.'] },
  { id: 'darkstore', title: 'Dark Store Category Analysis', tools: 'Correlation, HTML', page: 'dark-store-category-analysis.html', img: 'darkstore',
    short: 'Which grocery categories should share an aisle in an online-only store.', tags: 'operations supply chain logistics category grocery statistics correlation retail planning consultant',
    proof: ['Used a correlation matrix to group 10 categories into 4 aisles for online order pickers.', 'Built a floor planner that scores any aisle layout.'] },
  { id: 'showmatch', title: 'Netflix Show Match', tools: 'Excel, correlation', page: 'netflix-show-match.html', img: 'showmatch',
    short: 'Sorts 9 shows into taste groups and recommends what to watch next.', tags: 'recommendation excel statistics correlation product customer insight data scientist personalisation',
    proof: ['Turned a Pearson correlation matrix in Excel into viewing recommendations.', 'Found 4 taste groups from 18,000 viewing records.'] }
];
const SKILLS = ['Python','Java','JavaScript','C++','PHP','SQL','MySQL','Pandas','HTML','CSS','VS Code','Google Colab','Jupyter','Power BI','Tableau','Excel','KNIME','Claude','Spark','Azure Data Factory (ADF)','Azure Synapse','Azure Datalake','SQL Server','Git','draw.io','Data warehousing','Azure','Streamlit','Vibe coding','Databricks','Data Wrangling','Data storytelling','K-means clustering','Statistics','Microsoft Fabric','MS Gen AI','Trello','Jira','Confluence'];
const EXPERIENCE = {
  tdai: 'Full Stack Data Professional Intern at TDAI, October 2026 to present',
  freelance: 'Freelance Web Designer & Developer on Upwork and Fiverr, 2019 to 2022',
  mba: 'MBA in Business Analytics at IMC, Hobart, February 2026 to November 2027',
  bit: 'Bachelor of Information Technology, Crown Institute of Higher Education, 2023 to 2025'
};

/* Everyday Rewards case study */
const FACTS = {
  earned: ['31.1M', 'points earned in two years'], redeemed: ['772K', 'points redeemed'], rate: ['2.48%', 'of earned points redeemed'],
  unused: ['30.4M', 'points still unused'], never: ['58.5%', 'of members never redeemed'], never_n: ['5,851', 'members never redeemed'],
  visits: ['5.2%', 'of transactions include a redemption'], members: ['10,000', 'loyalty members'], tx: ['105,508', 'transactions'],
  stores: ['11', 'Sydney stores'], y24: ['2.51%', 'redeemed in 2024'], y25: ['2.45%', 'redeemed in 2025'],
  low_shop: ['82.1%', 'never redeemed, 1 to 5 transactions'], high_shop: ['36.8%', 'never redeemed, 15 or more transactions'],
  best: ['2.60%', 'Sydney, the highest store'], worst: ['2.31%', 'Hornsby, the lowest store'], dax: ['21', 'DAX measures']
};
const CASE = {
  'The question': 'How are loyalty members earning and spending their points, and which stores, customers and reward types drive it?',
  'What I built': 'A Power BI report with a main dashboard and two drill-through pages, on 10,000 loyalty members and 105,508 transactions across 11 Sydney stores, from January 2024 to December 2025. I also rebuilt it as an interactive web dashboard from the same data, with the same numbers. It was a project in my TDAI internship.',
  'The problem': 'Members earned 31.1M points but redeemed only 772K, which is 2.48%. Only 5.2% of transactions include a redemption, and 5,851 of 10,000 members never redeemed in two years. The rate didn’t improve: 2.51% in 2024, 2.45% in 2025.',
  'Why it’s happening': 'It isn’t one store: all 11 sit between 2.31% and 2.60%. A bigger balance doesn’t help either: members redeem on about 5% of visits whether they hold 500 points or 5,000. The members who never redeem are mostly the ones who shop least often. 82.1% of members with 1 to 5 transactions never redeemed, against 36.8% of members with 15 or more.',
  'What I’d recommend': 'Remind members at checkout and in the app once their balance is worth something, and target the 5,851 who have never redeemed, starting with less frequent shoppers. Then track each store against the 2.48% baseline the report already measures. These are ideas to test with a trial.',
  'How I built it': 'Cleaned the customer and transaction tables in Power Query, joined them one-to-many on customer_id, and wrote 21 DAX measures, including filter-proof totals with CALCULATE and ALL. Drill-through pages open for any store or customer, and text measures write the summary.',
  'Limits': 'This is a practice dataset, not real Woolworths data, and the project is not affiliated with or endorsed by Woolworths. Members earn about 1 point per $1 spent, and each redeemed point is worth about $1. Members all registered in 2023.'
};

export { SITE, PROJECTS, SKILLS, EXPERIENCE, FACTS, CASE };
