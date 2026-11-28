import { Link, Redirect, Route, Router, Switch } from "wouter";
import Home from "@/pages/Home";
import SiteNavigation from "@/components/SiteNavigation";

export default function App() {
  return (
    <Router base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
      <SiteNavigation />
      <Switch>
        <Route path="/about"><Redirect to="/#about" replace /></Route>
        <Route path="/" component={Home} />
        <Route><main className="missing-page"><h1>A little off course.</h1><Link href="/">Back home</Link></main></Route>
      </Switch>
    </Router>
  );
}
