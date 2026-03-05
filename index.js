const express = require('express')
const cors = require('cors')
const app = express()
const port = process.env.PORT || 3000

const admin = require("firebase-admin");
const serviceAccount = require("./firebase-admin-server-token.json");

const cookieParser = require('cookie-parser')
const jwt = require('jsonwebtoken')
require('dotenv').config();

// middleware
app.use(cors({
    origin: ['http://localhost:5173'],
    credentials: true
}))
app.use(express.json())
app.use(cookieParser())


admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});


// const varifyToken = (req,res,next) =>{
//     const token = req?.cookies?.token
//     // console.log('inside the middleware',token)
//     if(!token)
//     {
//         return res.status(401).send({message: 'Unauthorised access'})
//     }
//     // verify
//     jwt.verify(token,process.env.JWT_ACCESS_TOKEN, (err,decoded) =>{
//         if(err){
//             return res.status(401).send({message: 'Unauthorised access'})
//         }
//         req.decoded = decoded
//         next()
//     })

// }

// varify firebase token
const varifyFirebaseToken = async (req, res, next) => {
    const authHeader = req.headers.authorization
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).send({ message: 'Unauthoraization access' })
    }
    const token = authHeader.split(' ')[1]
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        req.decoded = decoded
        // console.log('Decoded ',decoded)
        next()
    }
    catch (error) {
        return res.status(401).send({ message: 'Unauthoraised access' })
    }
}

const varifyFirebaseEmailAddress = (req, res, next) => {
    if (req.query.email !== req.decoded.email) {
        return res.status(403).send({ message: 'forbidden access' })
    }
    next()
}

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.kjztiqq.mongodb.net/?appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        // Connect the client to the server	(optional starting in v4.7)
        await client.connect();

        const jobsCollections = client.db('carrer-core').collection('jobs')
        const applicationCollections = client.db('carrer-core').collection('applications')

        // jwt token related api
        app.post('/jwt', async (req, res) => {
            const userData = req.body
            const token = jwt.sign(userData, process.env.JWT_ACCESS_TOKEN, { expiresIn: '1h' });

            // set cookiee 
            res.cookie('token', token, {
                httpOnly: true,
                secure: false
            })
            res.send({ success: true })
            // res.send({token})
        })

        // find all jobs api
        app.get('/jobs',async (req, res) => {
            console.log(req.query)
            const email = req.query.email

            // console.log('inside this application', req.cookies)
            const query = {}
            if (email) {
                query.hr_email = email
            }
            const result = await jobsCollections.find(query).toArray()
            res.send(result)
        })

        // findone job id
        app.get('/jobs/:id', async (req, res) => {
            const id = req.params.id
            const result = await jobsCollections.findOne({ _id: new ObjectId(id) })
            res.send(result)
        })

        //Job application related api
        app.get('/applications', varifyFirebaseToken,varifyFirebaseEmailAddress, async (req, res) => {
            const email = req.query.email
            const query = {
                email: email
            }
            const result = await applicationCollections.find(query).toArray()

            // bad way aggregate data
            for (const application of result) {
                const jobId = application.jobId
                const job = await jobsCollections.findOne({ _id: new ObjectId(jobId) })
                application.title = job.title
                application.company = job.company
                application.company_logo = job.company_logo
            }
            res.send(result)
        })

        // findout from application with my posted job id
        app.get('/applications/job/:job_id', async (req, res) => {
            const job_id = req.params.job_id
            console.log(job_id)
            const result = await applicationCollections.find({ jobId: job_id }).toArray()
            res.send(result)
        })

        // my posted jobs could be done but should not be done
        // app.post('/jobsByEmailAddress',async(req,res) =>{
        //     const email = req.query.hr_email
        //     const query = {hr_email: email}
        //     console.log(email)
        //     const result =await jobsCollections.find(query).toArray()
        //     res.send(result)
        // })


        // Add Jobs
        app.post('/jobs', async (req, res) => {
            const AddJob = req.body
            const result = await jobsCollections.insertOne(AddJob)
            res.send(result)
        })

        app.post('/applications', async (req, res) => {
            const Application = req.body
            console.log(Application)
            const result = await applicationCollections.insertOne(Application)
            res.send(result)
        })


        app.patch('/applications/:app_id', async (req, res) => {
            const updated = req.body.status
            console.log(updated)
            const filter = { _id: new ObjectId(req.params.app_id) }
            const updatedDoc = {
                $set: {
                    status: updated
                }
            }
            const result = await applicationCollections.updateOne(filter, updatedDoc)
            res.send(result)
        })
        // Send a ping to confirm a successful connection
        // await client.db("admin").command({ ping: 1 });
        // console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);



app.get('/', (req, res) => {
    res.send('Hello World!')
})

app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})