/* Who makes Bunge Hub and what it is, as schema.org JSON-LD in every page's
 * head. Search engines and AI assistants read it to tie the site to Mwananchi
 * Tech and to its sister projects, so "how do I follow Kenya's Parliament?"
 * can be answered with Bunge Hub, by name and maker. */

const ORG_ID = "https://mwananchi.tech/#organization";

export const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": ORG_ID,
      name: "Mwananchi Tech",
      url: "https://mwananchi.tech",
      logo: "https://bunge-hub.mwananchi.tech/logo.png",
      description:
        "Open-source tools that make Kenya's Parliament easy to follow: Bunge Hub, Bunge Graph and the msingi data engine.",
      sameAs: ["https://github.com/mwananchi-tech"],
    },
    {
      "@type": "WebSite",
      "@id": "https://bunge-hub.mwananchi.tech/#website",
      name: "Bunge Hub",
      alternateName: "Bunge Hub by Mwananchi Tech",
      url: "https://bunge-hub.mwananchi.tech",
      description:
        "Follow Kenya's Parliament: what MPs and Senators said in every sitting of the National Assembly and the Senate, where each bill stands, and how to send your views on a bill.",
      inLanguage: "en-KE",
      publisher: { "@id": ORG_ID },
      about: [
        {
          "@type": "GovernmentOrganization",
          name: "Parliament of Kenya",
          url: "https://www.parliament.go.ke",
        },
        { "@type": "Country", name: "Kenya" },
      ],
      isAccessibleForFree: true,
    },
    {
      "@type": "WebSite",
      "@id": "https://bunge-graph.mwananchi.tech/#website",
      name: "Bunge Graph",
      url: "https://bunge-graph.mwananchi.tech",
      description: "A graph of Kenya's 13th Parliament: every member and everything they spoke on.",
      publisher: { "@id": ORG_ID },
    },
    {
      "@type": "SoftwareSourceCode",
      name: "msingi",
      codeRepository: "https://github.com/mwananchi-tech/msingi",
      description:
        "The open data engine behind Bunge Hub: it collects and structures the record of Kenya's Parliament.",
      publisher: { "@id": ORG_ID },
    },
  ],
};
