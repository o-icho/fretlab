import Image from "next/image";
import Link from "next/link";
import { ArticleCards } from "@/components/ArticleCards";
import { Container } from "@/components/Container";
import { Icon } from "@/components/Icon";
import { getFeatureDefinition, isFeatureEnabled, type FeatureId } from "@/config/features";
import { tools } from "@/lib/content";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, pageMetadata } from "@/lib/metadata";
import styles from "./home.module.css";

export const metadata = pageMetadata(DEFAULT_TITLE, DEFAULT_DESCRIPTION, "/", true);

const featuredIds: FeatureId[] = ["tuner", "metronome", "chordDictionary", "scales"];
const featuredTools = featuredIds.filter(isFeatureEnabled).map(getFeatureDefinition);
const tracks = tools.find(tool => tool.id === "backingTracks");
const moreTools = tools.filter(tool => !featuredIds.includes(tool.id) && tool !== tracks);
const groups = [
  { title: "Rythme et écoute", tools: moreTools.filter(tool => tool.id === "drumMachine" || tool.id === "earTraining") },
  { title: "Tonalité et instrument", tools: moreTools.filter(tool => tool.id !== "drumMachine" && tool.id !== "earTraining") },
];

export default function Home() {
  return (
    <>
      <section className={styles.hero} aria-labelledby="home-title">
        <div className={styles.photo}>
          <Image src="/images/guitare-studio.webp" alt="" fill fetchPriority="high"
            loading="eager" sizes="(max-width: 700px) 100vw, 65vw" />
        </div>
        <Container>
          <div className={styles.heroCopy}>
            <h1 id="home-title">L’atelier guitare</h1>
            <p>Des outils pour l’accordage, le rythme et l’harmonie.</p>
            <ul id="outils" className={styles.featuredTools} aria-label="Outils principaux">
              {featuredTools.map((tool) => (
                <li key={tool.id}>
                  <Link href={tool.href}>
                    <Icon name={tool.icon} size={25} />
                    <span>{tool.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {tracks && <Link className={styles.tracks} href={tracks.href}>
              <Icon name={tracks.icon} size={28} />
              <span><strong>{tracks.name}</strong><span>Accompagnements et grilles d’accords</span></span>
              <Icon name="arrow" size={22} />
            </Link>}
          </div>
        </Container>
      </section>
      <Container>
        <section className={styles.section} aria-labelledby="tools-title">
          <h2 id="tools-title">Autres outils</h2>
          <div className={styles.groups}>
            {groups.filter(group => group.tools.length > 0).map(group => (
              <div key={group.title}>
                <h3>{group.title}</h3>
                <ul className={styles.tools}>
                  {group.tools.map(tool => (
                    <li key={tool.id}>
                      <Link href={tool.href}>
                        <Icon name={tool.icon} size={26} />
                        <span>{tool.name}</span>
                        <Icon name="arrow" size={18} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
        <section className={styles.section} aria-labelledby="articles-title">
          <div className={styles.sectionHeading}>
            <h2 id="articles-title">Le journal</h2>
            <Link href="/articles">Tous les articles <Icon name="arrow" size={18} /></Link>
          </div>
          <ArticleCards />
        </section>
      </Container>
    </>
  );
}
