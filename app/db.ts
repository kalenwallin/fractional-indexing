import Dexie, { type EntityTable } from "dexie";

export interface Item {
  id: string;
  text: string;
  order: string;
  author?: string | null;
  updatedby?: string | null;
  completed?: boolean;
}

export interface Comment {
  id: string;
  itemId: string;
  text: string;
  order: string;
  author?: string | null;
  updatedby?: string | null;
  createdAt: string;
}

const db = new Dexie("FractionalIndexingDB") as Dexie & {
  items: EntityTable<Item, "id">;
  comments: EntityTable<Comment, "id">;
};

// Schema declaration
db.version(1).stores({
  items: "id, order", // Primary key and indexed props
});

// Add new version for comments table
db.version(2).stores({
  items: "id, order",
  comments: "id, itemId, order", // Primary key and indexed props
});

export { db };
