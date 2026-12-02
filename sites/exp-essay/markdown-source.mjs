// Rebuild the browser bundle with node sites/exp-essay/build-markdown.mjs.
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";

const pipeline = unified().use(remarkParse).use(remarkGfm).use(remarkRehype, {
  footnoteLabel: "각주", footnoteBackLabel: "본문으로 돌아가기"
});
const tags = new Set("a blockquote br code del em h1 h2 h3 h4 h5 h6 hr img input li ol p pre section strong sup table tbody td th thead tr ul".split(" "));
const attributes = { id:"id", title:"title", alt:"alt", start:"start", align:"align" };

function toDom(node, parent, prefix) {
  if (node.type === "text") {
    parent.append(document.createTextNode(node.value));
    return;
  }
  if (node.type === "root") {
    for (const child of node.children) toDom(child, parent, prefix);
    return;
  }
  if (node.type !== "element" || !tags.has(node.tagName)) return;
  const el = document.createElement(node.tagName);
  for (const [name,value] of Object.entries(node.properties || {})) {
    if (Object.hasOwn(attributes,name)) el.setAttribute(attributes[name],name==="id" ? prefix+value : value);
    if (name==="href" || name==="src") {
      if(name==="src" && node.tagName==="img"){
        const local=globalThis.resolveEssayImage?.(String(value));
        if(local){el.src=local;el.loading="lazy";continue;}
      }
      try {
        const url = new URL(value,document.baseURI);
        if (name==="href" && String(value).startsWith("#")) {
          el.setAttribute("href","#"+prefix+String(value).slice(1));
          el.dataset.markdownFragment = prefix+String(value).slice(1);
        } else if (["http:","https:"].includes(url.protocol) || name==="href" && url.protocol==="mailto:") {
          el.setAttribute(name,url.href);
          if(name==="href") { el.target="_blank"; el.rel="noopener noreferrer"; }
          else { el.loading="lazy"; el.referrerPolicy="no-referrer"; }
        }
      } catch { /* Ignore malformed URLs. */ }
    }
    if (name === "ariaLabel") el.setAttribute("aria-label",value);
  }
  if (node.tagName === "input") {
    el.type = "checkbox";
    el.disabled = true;
    el.checked = Boolean(node.properties.checked);
    if (el.checked) el.setAttribute("checked","");
  }
  for (const child of node.children) toDom(child,el,prefix);
  parent.append(el);
}
let renderCount = 0;
globalThis.renderEssayMarkdown = value => {
  const container = document.createElement("div");
  toDom(pipeline.runSync(pipeline.parse(String(value ?? ""))),container,"md-"+ ++renderCount+"-");
  return container.innerHTML;
};
