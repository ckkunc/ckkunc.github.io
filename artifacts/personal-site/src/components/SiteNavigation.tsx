export default function SiteNavigation() {
  const home = import.meta.env.BASE_URL;
  return <header className="site-navigation">
    <nav aria-label="Main navigation">
      <a href={`${home}#top`}>Home</a>
      <a href={`${home}#about`}>About</a>
    </nav>
  </header>;
}
