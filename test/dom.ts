// The FBS integration parses HTML with the browser's DOMParser. Node has none, so the tests use happy-dom's.
// happy-dom follows the HTML parsing rules the way Chrome does (attribute names are lower-cased, a table row
// gets its implied <tbody>); linkedom, the smaller choice, does neither, so it would test a different parser.
import { Window } from "happy-dom";

if (!("DOMParser" in globalThis)) {
  (globalThis as { DOMParser?: unknown }).DOMParser = new Window().DOMParser;
}
