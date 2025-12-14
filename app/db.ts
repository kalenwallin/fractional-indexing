import Dexie, { type EntityTable } from "dexie";

export interface Item {
  id: string;
  text: string;
  order: string;
  updatedby?: string | null;
  completed?: boolean;
}

const db = new Dexie("FractionalIndexingDB") as Dexie & {
  items: EntityTable<Item, "id">;
};

// Schema declaration
db.version(1).stores({
  items: "id, order", // Primary key and indexed props
});

export { db };
