Store Appp Part 4 - Readmetxt

How To Run:
1. make sure mongodb is installed and open compass and connect it
2. open terminal and cd into this folder
3. run npm install
4. run node server.js
5. go to http://localhost:3000 in your browser

How To Use:
- when you first open it you need to login or register a username
- home page has buttons to navigate the store
- click "Generate Products" to add 20 fake products to the database
- click "View Products" to see all products with stock levels and ratings
  - items with 0 stock cant be added to cart
- click "View Cart" to see whats in your cart
- click "Past Orders" to see your order history
- click "Logout" to log out

Shopping Cart:
- click "Add To Cart" next to any item to add it
- in the cart page you can remove items one at a time
- click checkout to buy everything
  - if theres not enough stock it will tell you what changed
  - if all good it clears your cart and updates the stock

Reviews:
- go to Past Orders to leave a review on items you bought
- pick 1-5 stars from the dropdown and hit submit
- once you review an item it shows the stars and cant be changed
- average ratings show up on the products page
- ratings are shown in half star increments, so 4.9 shows as 4.5

Notes:
- mongodb needs to be running before you start the server
- the database is called storeDB
- you can test stock issues by opening an incognito window