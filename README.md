# Until Home

Sponsor one rescue pet's care until it is adopted. You are charged at the end of each month, only for the days the pet was still waiting.

Made for the PetFinder.my AI Fur Good hackathon on Kaggle. It is a demo: the pets are made up and every payment is simulated.

- Try it: https://abhinav343.github.io/until-home/
- Watch it: https://youtu.be/zJ0WOJtr558 (2 minutes, computer voice)
- The model and its tests, as a Kaggle notebook: https://www.kaggle.com/code/abhinav3437/until-home-waiting-time

On 14,993 past listings, if one pet in five gets a sponsor, putting the pets with the most photos first reaches 14% of those that wait over 100 days. Picking at random reaches 20%, and the order used here 37%.

![The Until Home cover](docs/cover.png)

## Run it
There is nothing to install or build. Serve the `web` folder with any static server:

    cd web
    python -m http.server 8000

Run the tests with Node 20 or later: `node --test`

## What is where
- `web/`: the site. `model.js` scores a pet in the browser, `funding.js` holds the money rules, `month.js` the month you can drag a house along, `forecast.js` the income estimate, `embed.html` a card for another site.
- `model/train.py`: trains the model and writes `web/model.json` and `web/results.json`.
- `model/checks.py`: tests the ranking, which pets other list orders would reach, the updated odds and the budget, and writes `web/checks.json`.
- `model/make_notebook.py`: builds the Kaggle notebook from the same code.
- `tests/`: money rules, a check that the browser and Python agree, and every page run in a small stand-in for a browser.

## Train it again
Download the starter data from the Kaggle competition page into `data/petfinder-adoption-prediction/`, then run `python model/train.py` and `python model/checks.py` from the project folder. They need numpy, pandas and scikit-learn. New listings with the same columns work too. The data is not in this repository.

## Licence
Code: MIT, see `LICENSE`. The typeface is Archivo, under the SIL Open Font License in `web/archivo-OFL.txt`. The photos in `web/photos` come from Wikimedia Commons under their own licences, listed in `web/pets.json` and at the bottom of the site.
