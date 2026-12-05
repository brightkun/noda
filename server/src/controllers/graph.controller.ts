import { Request, Response } from "express";
import { tagQuerySchema } from "../schemas/notes.schema";
import { getUserId } from "../utils/getUserId";
import * as graphService from "../services/graph.service";

export const getGraph = async (req: Request, res: Response) => {
  const { tag } = tagQuerySchema.parse(req.query);

  res.json(await graphService.getGraph(getUserId(req), tag));
};
