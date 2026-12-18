// import express from 'express';
// import Redis from "redis"
// import {MongoClient} from "mongodb"

// const PORT = process.env.PORT || 3000;
// const URL = "https://dummyjson.com/products?limit=0&delay=2000"
// const mongo_uri = 'mongodb://127.0.0.1:27017';
// const dbName = 'redis_test';


// const app = express();
// const redisClient = Redis.createClient()
// const mongodbClient = new MongoClient(mongo_uri)
// let db,key ="data"




// app.use(express.json());
// app.get('/seed/products', async (req, res) => {
//     console.log(req.url)
//     try {
//         const cacheData = await redisClient.get(key)

//         if (cacheData != null) {
//             res.json(JSON.parse(cacheData))
//         } else {

//             const response = await fetch(URL)
//             const data = await response.json()
//             await redisClient.setEx(key, 60, JSON.stringify(data))
//             res.json(data);

//         }
//     } catch (error) {
//         console.log("err",error)
//     }


// });




// app.get('/items/:id', (req, res) => {
//     res.json({ id: req.params.id });
// });
// app.use((err, req, res, next) => {
//     console.error(err);
//     res.status(500).json({ error: 'Internal server error' });
// });



// async function startConnection (){

//     try {
//         await redisClient.connect();
//         await mongodbClient.connect();
//         console.log("mongo connected ")
//         db = mongodbClient.db(dbName)

//         app.listen(PORT, () => {
//             console.log(`Server running on http://localhost:${PORT}`);
//         });

        
//     } catch (error) {
//         console.error("err")
//         process.exit(1);
//     }

// }
// startConnection()



import express from 'express';
import { createClient } from 'redis';
import { MongoClient } from 'mongodb';

const PORT = process.env.PORT || 3000;
const DUMMY_URL = 'https://dummyjson.com';
const MONGO_URI = 'mongodb://127.0.0.1:27017';
const DB_NAME = 'redis_test';
const CACHE_TTL = 60; // Durée de vie du cache en secondes

const app = express();
const redisClient = createClient();
const mongodbClient = new MongoClient(MONGO_URI);

let db;

app.use(express.json());

// Middleware de cache Redis ciblant uniquement les URLs commençant par /products
const productsCacheMiddleware = async (req, res, next) => {
  if (!req.originalUrl.startsWith('/products')) {
    return next();
  }

  const startTime = performance.now();
  const cacheKey = req.originalUrl; // ex: "/products?limit=10&skip=5"

  try {
    const cachedData = await redisClient.get(cacheKey);

    if (cachedData !== null) {
      const duration = `${(performance.now() - startTime).toFixed(2)} ms`;
      return res.json({
        cache: 'HIT',
        duration,
        ...JSON.parse(cachedData),
      });
    }

    // Si MISS : on passe la clé et le chrono à la route suivante
    res.locals.cacheKey = cacheKey;
    res.locals.startTime = startTime;
    next();
  } catch (error) {
    next(error);
  }
};

app.use(productsCacheMiddleware);

// 1. Endpoint /seed/products : insère les produits dans MongoDB s'ils n'existent pas
app.get('/seed/products', async (req, res, next) => {
  try {
    const productsCollection = db.collection('products');
    const existingCount = await productsCollection.countDocuments();

    if (existingCount > 0) {
      return res.json({
        message: 'Les produits existent déjà dans la base MongoDB.',
        count: existingCount,
      });
    }

    const response = await fetch(DUMMY_URL);
    const data = await response.json();

    const result = await productsCollection.insertMany(data.products);

    // On vide d'éventuels anciens caches /products
    const keys = await redisClient.keys('/products*');
    if (keys.length > 0) {
      await redisClient.del(keys);
    }

    res.status(201).json({
      message: 'Produits importés avec succès dans MongoDB.',
      insertedCount: result.insertedCount,
    });
  } catch (error) {
    next(error);
  }
});

// 2. Endpoint /products?limit=...&skip=... avec cache Redis et métriques
app.get('/products', async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = parseInt(req.query.skip, 10) || 0;

    const productsCollection = db.collection('products');
    const [products, total] = await Promise.all([
      productsCollection.find({}, { projection: { _id: 0 } }).skip(skip).limit(limit).toArray(),
      productsCollection.countDocuments(),
    ]);

    const payload = {
      products,
      total,
      skip,
      limit,
    };

    // Enregistrement dans Redis avec l'URL complète comme clé
    await redisClient.setEx(res.locals.cacheKey, CACHE_TTL, JSON.stringify(payload));

    const duration = `${(performance.now() - res.locals.startTime).toFixed(2)} ms`;

    res.json({
      cache: 'MISS',
      duration,
      ...payload,
    });
  } catch (error) {
    next(error);
  }
});

// Middleware de gestion d'erreurs global
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

// Démarrage des connexions Redis + MongoDB + Express
async function startServer() {
  try {
    await redisClient.connect();
    console.log('Redis connecté');

    await mongodbClient.connect();
    console.log('MongoDB connecté');
    db = mongodbClient.db(DB_NAME);

    app.listen(PORT, () => {
      console.log(`Serveur démarré sur http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Erreur au démarrage :', error);
    process.exit(1);
  }
}

startServer();
