
let form = document.getElementById("applicationForm");

form.addEventListener("submit", function (event) {

    event.preventDefault();

    let company = document.getElementById("company").value;
    let role = document.getElementById("role").value;

    let message = document.getElementById("message");

    if (company === "" || role === "") {
        alert ("Please fill all fields!");
    } else {
        alert ("Application saved successfully!");
    }

});


