import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express4';
import type { Express, Request } from 'express';
import express from 'express';
import {
  type FieldNode,
  GraphQLError,
  Kind,
  type SelectionNode,
  type ValidationContext,
} from 'graphql';
import jwt from 'jsonwebtoken';
import { env, getJwtSecret } from '../config/env';
import type { AuthJwtPayload } from '../middleware/auth';
import { UserModel } from '../models/User';
import { type GraphQLContext, resolvers } from './resolvers';
import { typeDefs } from './schema';

const MAX_QUERY_DEPTH = 6;

/**
 * Pure GraphQL validation rule preventing deeply nested denial-of-service queries.
 */
function createDepthLimitRule(maxDepth: number) {
  return (context: ValidationContext) => ({
    Document: {
      enter(node: { definitions: ReadonlyArray<{ kind: string; selectionSet?: { selections: ReadonlyArray<SelectionNode> } }> }) {
        const measure = (
          selections: ReadonlyArray<SelectionNode>,
          depth: number
        ): number => {
          let deepest = depth;
          for (const sel of selections) {
            if (sel.kind === Kind.FIELD) {
              const field = sel as FieldNode;
              if (field.selectionSet) {
                const sub = measure(field.selectionSet.selections, depth + 1);
                if (sub > deepest) deepest = sub;
              }
            } else if (sel.kind === Kind.INLINE_FRAGMENT && sel.selectionSet) {
              const sub = measure(sel.selectionSet.selections, depth);
              if (sub > deepest) deepest = sub;
            }
          }
          return deepest;
        };

        for (const def of node.definitions) {
          if (def.kind === Kind.OPERATION_DEFINITION && def.selectionSet) {
            const depth = measure(def.selectionSet.selections, 1);
            if (depth > maxDepth) {
              context.reportError(
                new GraphQLError(
                  `Query depth ${depth} exceeds maximum allowed depth of ${maxDepth}.`,
                  { extensions: { code: 'QUERY_TOO_DEEP' } }
                )
              );
            }
          }
        }
      },
    },
  });
}

async function buildGraphQLContext({ req }: { req: Request }): Promise<GraphQLContext> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { user: null };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { user: null };
  }

  let decoded: AuthJwtPayload;
  try {
    decoded = jwt.verify(token, getJwtSecret()) as AuthJwtPayload;
  } catch {
    return { user: null, authError: 'Invalid or expired authentication token.' };
  }

  if (!decoded.sub) {
    return { user: null, authError: 'Invalid token payload.' };
  }

  const user = await UserModel.findById(decoded.sub).select('name role').lean();
  if (!user) {
    return { user: null, authError: 'Account associated with this token no longer exists.' };
  }

  return {
    user: {
      id: String(user._id),
      role: user.role,
      name: user.name,
    },
  };
}

let apolloServer: ApolloServer<GraphQLContext> | null = null;

/**
 * Starts Apollo Server and mounts it at /graphql on the existing Express app.
 * Must be awaited before Vite middleware or SPA wildcard catch-all routes.
 */
export async function mountGraphQL(app: Express): Promise<ApolloServer<GraphQLContext>> {
  if (!apolloServer) {
    apolloServer = new ApolloServer<GraphQLContext>({
      typeDefs,
      resolvers,
      introspection: env.nodeEnv !== 'production',
      validationRules: [createDepthLimitRule(MAX_QUERY_DEPTH)],
      formatError: (formattedError) => {
        if (env.nodeEnv === 'production') {
          return {
            message: formattedError.message,
            locations: formattedError.locations,
            path: formattedError.path,
            extensions: {
              code: formattedError.extensions?.code ?? 'INTERNAL_SERVER_ERROR',
            },
          };
        }
        return formattedError;
      },
    });
    await apolloServer.start();
  }

  app.use(
    '/graphql',
    express.json({ limit: '256kb' }),
    expressMiddleware(apolloServer, {
      context: buildGraphQLContext,
    })
  );

  return apolloServer;
}
