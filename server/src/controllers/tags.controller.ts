import { Request, Response } from "express";
import { getUserId } from "../utils/getUserId";
import * as tagsService from "../services/tags.service";

export const getTags = async (req: Request, res: Response) => {
  res.json(await tagsService.listTags(getUserId(req)));
};
