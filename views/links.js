// Links: groups are whatever the links use, so the picker always offers the groups already in the trip.
import { db, tripId, missing } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { safeUrl, groupLinks, groupNames, canonicalGroup } from "../js/lib/links.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed } = Vue;

const emptyLink = () => ({ name: "", description: "", url: "", group: "" });

export default {
  name: "Links",
  view: "views/links.html",
  setup({ links, myUid, nameOf, canManage }) {
    const showLinkForm = ref(false);
    const editingLinkId = ref(null);
    const linkForm = ref(emptyLink());
    const linkError = ref("");
    const linkSearch = ref("");

    const linkGroupNames = computed(() => groupNames(links.value));
    const groupedLinks = computed(() => groupLinks(links.value, linkSearch.value));

    function editLink(l) {
      editingLinkId.value = l.id;
      const { id, uid, createdAt, updatedAt, ...fields } = l;
      linkForm.value = fields;
      linkError.value = "";
    }
    function cancelLinkEdit() {
      editingLinkId.value = null;
      showLinkForm.value = false;
      linkForm.value = emptyLink();
      linkError.value = "";
    }
    async function saveLink() {
      const l = linkForm.value;
      const group = canonicalGroup(l.group || "", linkGroupNames.value);
      linkError.value = missing({ ...l, group }, ["name", "group", "url"]);
      if (linkError.value) return;
      const url = safeUrl(l.url);
      if (!url) return (linkError.value = "The link must start with https:// or http://.");
      const data = { name: l.name.trim(), description: (l.description || "").trim(), url, group };
      try {
        if (editingLinkId.value) {
          await updateDoc(doc(db, "trips", tripId, "links", editingLinkId.value), {
            ...data,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "links"), {
            ...data,
            uid: myUid.value,
            createdAt: serverTimestamp(),
          });
        }
        cancelLinkEdit();
      } catch (err) {
        linkError.value = err.message;
      }
    }
    async function removeLink(l) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "links", l.id));
      } catch (err) {
        reportSaveError(err, () => removeLink(l));
      }
    }

    return {
      links,
      showLinkForm,
      editingLinkId,
      linkForm,
      linkError,
      linkSearch,
      linkGroupNames,
      groupedLinks,
      safeUrl,
      myUid,
      nameOf,
      canManage,
      editLink,
      cancelLinkEdit,
      saveLink,
      removeLink,
    };
  },
};
